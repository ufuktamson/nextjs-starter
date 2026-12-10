import 'server-only';

import { isAppError } from '@/core/errors/app-error';

import { createAuthApi, type AuthApi } from '../api/auth-api';
import { getAuthConfig } from '../config';
import { getRefreshCoordinator } from './refresh-coordinator';
import { isAccessTokenExpired, sessionFromTokens, type Session } from './session-codec';
import { clearSession, readSession, writeSession } from './session-store';

/** The session cannot continue: the user must sign in again. The cookie is already cleared. */
export class SessionEndedError extends Error {
  constructor(readonly reason: string) {
    super(`Session ended: ${reason}`);
    this.name = 'SessionEndedError';
  }
}

/** Another request rotated this refresh token moments ago (REFRESH_TOKEN_SUPERSEDED). */
export class SessionSupersededError extends Error {
  constructor() {
    super('Refresh token superseded by a concurrent refresh');
    this.name = 'SessionSupersededError';
  }
}

const API = Symbol.for('tamson.auth.api');

/** One API client per base URL and process, shared by every route bundle. */
export function getAuthApi(): AuthApi {
  const store = globalThis as typeof globalThis & { [API]?: Map<string, AuthApi> };
  store[API] ??= new Map();
  const { apiUrl } = getAuthConfig();
  let api = store[API].get(apiUrl);
  if (!api) {
    api = createAuthApi(apiUrl);
    store[API].set(apiUrl, api);
  }
  return api;
}

/**
 * Rotates the session's tokens and stores the new cookie. Only for Route Handlers and Server
 * Actions, which may set cookies. Outcomes follow api-contracts.md "Client behavior":
 * success stores the pair; SUPERSEDED re-reads the cookie once and uses it if it changed,
 * otherwise throws SessionSupersededError; INVALID or REUSED clears the session and throws
 * SessionEndedError. Network errors propagate as AppError and nothing is retried.
 */
export async function refreshStoredSession(
  session: Session,
  requestId?: string | null,
): Promise<Session> {
  try {
    const pair = await getRefreshCoordinator().refresh(session.refreshToken, (token) =>
      getAuthApi().refreshSession(token, requestId),
    );
    const next = sessionFromTokens(pair, session.userId);
    await writeSession(next);
    return next;
  } catch (error) {
    if (!isAppError(error)) throw error;
    if (error.code === 'REFRESH_TOKEN_SUPERSEDED') {
      const latest = await readSession();
      if (latest && latest.refreshToken !== session.refreshToken && !isAccessTokenExpired(latest)) {
        return latest;
      }
      throw new SessionSupersededError();
    }
    if (error.code === 'REFRESH_TOKEN_INVALID' || error.code === 'REFRESH_TOKEN_REUSED') {
      await clearSession();
      throw new SessionEndedError(error.code);
    }
    throw error;
  }
}

async function refreshOrEnd(session: Session, requestId?: string | null): Promise<Session> {
  try {
    return await refreshStoredSession(session, requestId);
  } catch (error) {
    if (!(error instanceof SessionSupersededError)) throw error;
    await clearSession();
    throw new SessionEndedError('REFRESH_TOKEN_SUPERSEDED');
  }
}

/**
 * Runs an authenticated API operation from a Route Handler or Server Action. An expired access
 * token is refreshed first. If the API still answers ACCESS_TOKEN_INVALID, the session is
 * refreshed and the operation retried exactly once. Throws SessionEndedError when signed out.
 */
export async function withSession<T>(
  operation: (session: Session) => Promise<T>,
  requestId?: string | null,
): Promise<T> {
  let session = await readSession();
  if (!session) throw new SessionEndedError('NO_SESSION');
  if (isAccessTokenExpired(session)) session = await refreshOrEnd(session, requestId);
  try {
    return await operation(session);
  } catch (error) {
    if (!isAppError(error) || error.code !== 'ACCESS_TOKEN_INVALID') throw error;
    session = await refreshOrEnd(session, requestId);
    return operation(session);
  }
}
