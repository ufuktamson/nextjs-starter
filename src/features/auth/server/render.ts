import 'server-only';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';

import { isAppError } from '@/core/errors/app-error';
import type { Locale } from '@/core/i18n/locales';
import { REQUEST_ID_HEADER } from '@/core/logging/request-id';

import type { CurrentUser } from '../api/types';
import { refreshPath, signInPath } from '../paths';
import { safeReturnTo } from '../return-to';
import { getAuthApi } from './auth-service';
import { isAccessTokenExpired } from './session-codec';
import { readSession } from './session-store';

/**
 * The signed-in user for a Server Component. Server Components cannot set cookies, so this never
 * refreshes: with no session it redirects to sign-in, and with an expired or rejected access
 * token it redirects to the refresh Route Handler, which returns to the current page.
 */
export async function requireUser(): Promise<CurrentUser> {
  const requestHeaders = await headers();
  const returnTo = safeReturnTo(requestHeaders.get('x-request-path'));
  const requestId = requestHeaders.get(REQUEST_ID_HEADER);
  const session = await readSession();
  if (!session) redirect(signInPath((await getLocale()) as Locale, returnTo));
  if (isAccessTokenExpired(session)) redirect(refreshPath(returnTo));
  try {
    return await getAuthApi().getCurrentUser(session.accessToken, requestId);
  } catch (error) {
    if (isAppError(error) && error.code === 'ACCESS_TOKEN_INVALID') {
      redirect(refreshPath(returnTo));
    }
    throw error;
  }
}

/** True when a session cookie is present (no API call); for navigation, not authorization. */
export async function hasSession(): Promise<boolean> {
  return (await readSession()) !== null;
}
