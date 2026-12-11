import 'server-only';

import { isAppError } from '@/core/errors/app-error';

import { createAuthApi, type AuthApi } from '../api/auth-api';
import { getAuthConfig } from '../config';
import { getRefreshCoordinator, type RefreshCoordinator } from './refresh-coordinator';
import { isAccessTokenExpired, sessionFromTokens, type Session } from './session-codec';
import {
  endCredential,
  readSession,
  writeRefreshedSession,
  type StoredSession,
} from './session-store';

/** The session cannot continue: the user must sign in again. Only the failed credential is retired. */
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

/** One API client per configuration and process, shared by every route bundle. */
export function getAuthApi(): AuthApi {
  const store = globalThis as typeof globalThis & { [API]?: Map<string, AuthApi> };
  store[API] ??= new Map();
  const { apiUrl, forwardClientAddress } = getAuthConfig();
  const key = `${apiUrl} ${String(forwardClientAddress)}`;
  let api = store[API].get(key);
  if (!api) {
    api = createAuthApi(apiUrl, { forwardClientAddress });
    store[API].set(key, api);
  }
  return api;
}

/**
 * Only the request that owns the successful rotation may write the new credential.
 * Other requests can use the shared result without creating an out-of-order cookie write.
 */
export async function refreshStoredSession(
  session: StoredSession,
  requestId?: string | null,
  coordinator: RefreshCoordinator = getRefreshCoordinator(),
): Promise<{ session: StoredSession; ownsWrite: boolean }> {
  try {
    const { pair, ownsWrite } = await coordinator.refresh(session.refreshToken, (token) =>
      getAuthApi().refreshSession(token, requestId),
    );
    const next = sessionFromTokens(pair, session.userId);
    if (ownsWrite) await writeRefreshedSession(next, session.generation);
    return { session: { ...next, generation: session.generation }, ownsWrite };
  } catch (error) {
    if (!isAppError(error)) throw error;
    if (error.code === 'REFRESH_TOKEN_SUPERSEDED') throw new SessionSupersededError();
    if (error.code === 'REFRESH_TOKEN_INVALID' || error.code === 'REFRESH_TOKEN_REUSED') {
      await endCredential(session);
      throw new SessionEndedError(error.code);
    }
    throw error;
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
  if (isAccessTokenExpired(session))
    session = (await refreshStoredSession(session, requestId)).session;
  try {
    return await operation(session);
  } catch (error) {
    if (!isAppError(error) || error.code !== 'ACCESS_TOKEN_INVALID') throw error;
    session = (await refreshStoredSession(session, requestId)).session;
    return operation(session);
  }
}
