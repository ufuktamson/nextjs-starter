import 'server-only';

import { isAppError } from '@/core/errors/app-error';
import { problemResponse } from '@/core/errors/problem';
import { getLogger } from '@/core/logging/logger';
import { REQUEST_ID_HEADER } from '@/core/logging/request-id';

import { refreshPath, signInPath } from '../paths';
import { localeOfPath, safeReturnTo } from '../return-to';
import {
  getAuthApi,
  refreshStoredSession,
  SessionEndedError,
  SessionSupersededError,
  withSession,
} from './auth-service';
import { getRefreshCoordinator } from './refresh-coordinator';
import { isAccessTokenExpired } from './session-codec';
import { clearInactiveCookies, endCredential, readSession } from './session-store';

/** A relative redirect: the browser resolves it against the URL it requested. */
const seeOther = (location: string): Response =>
  new Response(null, { status: 303, headers: { location, 'cache-control': 'no-store' } });

/** Asks the API whether an access token is still accepted; other failures propagate. */
async function isAccessTokenAccepted(token: string, requestId: string | null): Promise<boolean> {
  try {
    await getAuthApi().getCurrentUser(token, requestId);
    return true;
  } catch (error) {
    if (isAppError(error) && error.code === 'ACCESS_TOKEN_INVALID') return false;
    throw error;
  }
}

/**
 * GET /api/auth/refresh?returnTo=<path>. Server Components cannot set cookies, so when they find
 * an expired access token they redirect here (security.md#web). This handler rotates the tokens,
 * sets the cookie and redirects back. If a concurrent request won the rotation
 * (REFRESH_TOKEN_SUPERSEDED), it redirects to itself once so that the browser can present the winner's cookie. The GET only ever rotates the caller's own tokens and reveals nothing.
 *
 * Server Components also come here when the API rejected an access token that has not expired
 * yet (revocation, key rotation, clock skew). Such a token is checked first: an accepted one is
 * not rotated, a rejected one is refreshed, and if even the new token is rejected the session
 * ends, so that the browser never bounces between the page and this handler.
 */
export async function handleRefreshRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const returnTo = safeReturnTo(url.searchParams.get('returnTo'));
  const retried = url.searchParams.get('retried');
  const attempt = retried === '2' ? 2 : retried === '1' ? 1 : 0;
  const locale = localeOfPath(returnTo);
  const requestId = request.headers.get(REQUEST_ID_HEADER);
  const log = getLogger().child({ requestId, route: 'auth.refresh' });

  await clearInactiveCookies();
  const session = await readSession();
  if (!session) return seeOther(signInPath(locale, returnTo));
  try {
    const unexpired = !isAccessTokenExpired(session);
    if (unexpired && (await isAccessTokenAccepted(session.accessToken, requestId))) {
      return seeOther(returnTo);
    }
    // A follow-up carries the browser's latest cookie. Never rotate again on that retry. If this
    // process rotated exactly this token moments ago, the winning response's cookie may not have
    // been stored yet when the browser sent the follow-up: allow one more, still without rotating.
    if (attempt === 1 && getRefreshCoordinator().rotatedRecently(session.refreshToken)) {
      return seeOther(refreshPath(returnTo, 2));
    }
    if (attempt > 0) return seeOther(signInPath(locale, returnTo));
    const { session: next, ownsWrite } = await refreshStoredSession(session, requestId);
    if (unexpired && !(await isAccessTokenAccepted(next.accessToken, requestId))) {
      await endCredential(next);
      throw new SessionEndedError('ACCESS_TOKEN_INVALID');
    }
    if (!ownsWrite) return seeOther(refreshPath(returnTo, 1));
    log.info('session refreshed', { userId: session.userId });
    return seeOther(returnTo);
  } catch (error) {
    if (error instanceof SessionSupersededError) {
      return seeOther(refreshPath(returnTo, 1));
    }
    if (error instanceof SessionEndedError) {
      log.warn('session ended', { userId: session.userId, reason: error.reason });
      return seeOther(signInPath(locale, returnTo));
    }
    log.error('session refresh failed', { userId: session.userId, error });
    return seeOther(signInPath(locale, returnTo, 'unavailable'));
  }
}

/**
 * GET /api/auth/session: the signed-in user for Client Components, or 401. Refreshes the tokens
 * in place when needed (Route Handlers may set cookies), with a single retry boundary.
 */
export async function handleSessionRequest(request: Request): Promise<Response> {
  const requestId = request.headers.get(REQUEST_ID_HEADER);
  await clearInactiveCookies();
  try {
    const user = await withSession(
      (session) => getAuthApi().getCurrentUser(session.accessToken, requestId),
      requestId,
    );
    return Response.json(
      { id: user.id, displayName: user.displayName, roles: user.roles },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  } catch (error) {
    if (error instanceof SessionSupersededError) {
      return problemResponse({
        title: 'Session refresh in progress',
        status: 409,
        code: 'REFRESH_TOKEN_SUPERSEDED',
        ...(requestId ? { requestId } : {}),
      });
    }
    if (error instanceof SessionEndedError) {
      return problemResponse({
        title: 'Not signed in',
        status: 401,
        code: 'UNAUTHENTICATED',
        ...(requestId ? { requestId } : {}),
      });
    }
    getLogger().error('session lookup failed', { requestId, error });
    const status = isAppError(error) && error.status === 0 ? 503 : 502;
    // 5xx bodies are reduced to INTERNAL_ERROR; the log line above has the cause.
    return problemResponse({
      title: 'Authentication service unavailable',
      status,
      code: 'INTERNAL_ERROR',
      ...(requestId ? { requestId } : {}),
    });
  }
}
