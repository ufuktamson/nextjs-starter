'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ValidationError, type AnyObject, type ObjectSchema } from 'yup';

import { isAppError, type AppError } from '@/core/errors/app-error';
import { locales } from '@/core/i18n/locales';
import { localizedPath } from '../paths';
import { getRequestLogger, type Logger } from '@/core/logging/logger';
import { REQUEST_ID_HEADER } from '@/core/logging/request-id';

import type { TokenPair } from '../api/types';
import { safeReturnTo } from '../return-to';
import { registerSchema, signInSchema, type AuthActionResult, type AuthFailure } from '../schemas';
import { getAuthApi } from './auth-service';
import { sessionFromTokens } from './session-codec';
import { activateSession, clearSession, readSession } from './session-store';

async function requestContext(): Promise<{ log: Logger; requestId: string | null }> {
  return {
    log: await getRequestLogger(),
    requestId: (await headers()).get(REQUEST_ID_HEADER),
  };
}

async function validate<T extends AnyObject>(
  schema: ObjectSchema<T>,
  input: unknown,
): Promise<{ value: T } | { fieldErrors: Record<string, string> }> {
  try {
    const value = await schema.validate(input, { abortEarly: false, stripUnknown: true });
    return { value: value as T };
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    const fieldErrors: Record<string, string> = {};
    for (const issue of error.inner) {
      if (issue.path && !(issue.path in fieldErrors)) fieldErrors[issue.path] = issue.message;
    }
    return { fieldErrors };
  }
}

function failureFor(error: AppError): AuthFailure {
  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return 'invalidCredentials';
    case 'RATE_LIMITED':
      return 'rateLimited';
    case 'EMAIL_TAKEN':
      return 'emailTaken';
    default:
      return error.status === 404 ? 'registrationDisabled' : 'unavailable';
  }
}

function registrationFieldErrors(error: AppError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const { field, code } of error.fields) {
    if (field === 'password') {
      switch (code) {
        case 'minLength':
          fields.password = 'passwordTooShort';
          break;
        case 'maxLength':
          fields.password = 'passwordTooLong';
          break;
        case 'commonPassword':
          fields.password = 'passwordCommon';
          break;
        default:
          fields.password = 'passwordRejected';
      }
    } else if (field === 'email') fields.email = 'emailInvalid';
    else if (field === 'displayName')
      fields.displayName = code === 'maxLength' ? 'displayNameTooLong' : 'displayNameRequired';
  }
  return fields;
}

const returnToOf = (input: unknown): string =>
  safeReturnTo((input as { returnTo?: unknown } | null)?.returnTo);

/**
 * Stores a new session. Any previous session in this browser (the same or another account) is
 * revoked first, so one browser never holds two token families (account isolation).
 */
async function startSession(pair: TokenPair, log: Logger, requestId: string | null) {
  const api = getAuthApi();
  const user = await api.getCurrentUser(pair.accessToken, requestId);
  const previous = await readSession(true);
  if (previous) {
    await api.revokeSession(previous.refreshToken, requestId).catch((error: unknown) => {
      log.warn('previous session revoke failed', { userId: previous.userId, error });
    });
  }
  await activateSession(sessionFromTokens(pair, user.id));
  log.info('signed in', { userId: user.id, replacedUserId: previous?.userId });
}

/** Sign in (Server Action; Next.js verifies the Origin). Redirects on success. */
export async function signIn(input: unknown): Promise<AuthActionResult> {
  const { log, requestId } = await requestContext();
  const parsed = await validate(signInSchema, input);
  if ('fieldErrors' in parsed) return { status: 'invalid', fieldErrors: parsed.fieldErrors };
  try {
    const pair = await getAuthApi().createSession(
      { email: parsed.value.email, password: parsed.value.password },
      requestId,
    );
    await startSession(pair, log, requestId);
  } catch (error) {
    if (!isAppError(error)) throw error;
    const failure = failureFor(error);
    log.warn('sign-in failed', { code: error.code, failure });
    return { status: 'error', failure };
  }
  redirect(returnToOf(input));
}

/** Register, then sign in. Clients show `registrationDisabled` when the API answers 404. */
export async function register(input: unknown): Promise<AuthActionResult> {
  const { log, requestId } = await requestContext();
  const parsed = await validate(registerSchema, input);
  if ('fieldErrors' in parsed) return { status: 'invalid', fieldErrors: parsed.fieldErrors };
  const api = getAuthApi();
  try {
    await api.registerUser(parsed.value, requestId);
    const pair = await api.createSession(
      { email: parsed.value.email, password: parsed.value.password },
      requestId,
    );
    await startSession(pair, log, requestId);
  } catch (error) {
    if (!isAppError(error)) throw error;
    if (error.code === 'VALIDATION_ERROR') {
      const fieldErrors = registrationFieldErrors(error);
      return Object.keys(fieldErrors).length > 0
        ? { status: 'invalid', fieldErrors }
        : { status: 'error', failure: 'registrationInvalid' };
    }
    const failure = failureFor(error);
    log.warn('registration failed', { code: error.code, failure });
    if (failure === 'emailTaken')
      return { status: 'invalid', fieldErrors: { email: 'emailTaken' } };
    return { status: 'error', failure };
  }
  redirect(returnToOf(input));
}

/**
 * Sign out: revoke the token family (idempotent on the API), clear the cookie, go home. The
 * cookie is cleared even when the API is unreachable.
 */
export async function signOut(formData: FormData): Promise<void> {
  const { log, requestId } = await requestContext();
  const session = await readSession(true);
  if (session) {
    await getAuthApi()
      .revokeSession(session.refreshToken, requestId)
      .catch((error: unknown) => {
        log.warn('sign-out revoke failed', { userId: session.userId, error });
      });
    log.info('signed out', { userId: session.userId });
  }
  await clearSession();
  const requested = formData.get('locale');
  const locale = locales.find((entry) => entry === requested) ?? locales[0];
  redirect(localizedPath(locale, '/'));
}
