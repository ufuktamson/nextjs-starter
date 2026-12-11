// Integration tests: the auth module's server code against the real local auth stub over HTTP.
// Only the Next.js request boundary (cookies, headers, locale) is replaced.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { site } from '@/core/config/site';
import { AppError } from '@/core/errors/app-error';
import { isolatedRequest, nextHeadersMock, request, setEnv } from '@/test/next-request';
import { testLocale } from '@/test/locales';
import { redirectTarget } from '@/test/redirect';

import { createAuthStub, DEMO_USER, type AuthStub } from '../../../scripts/auth-stub-server.mjs';
import { AccountBoundary } from './components/account-boundary';
import { handleRefreshRequest, handleSessionRequest } from './server';
import { register, signIn, signOut } from './server/actions';
import {
  getAuthApi,
  refreshStoredSession,
  SessionEndedError,
  SessionSupersededError,
} from './server/auth-service';
import { localizedPath } from './paths';
import { createRefreshCoordinator } from './server/refresh-coordinator';
import { requireUser } from './server/render';
import { accountScope, decodeSession, type Session } from './server/session-codec';
import { readSession, SESSION_COOKIE, writeRefreshedSession } from './server/session-store';

vi.mock('next/headers', () => nextHeadersMock);
vi.mock('next-intl/server', async () => {
  const { testLocale } = await import('@/test/locales');
  return { getLocale: () => Promise.resolve(testLocale) };
});

const SECRET = Buffer.alloc(32, 3);
/** A path in the test locale, and the same path URL-encoded for query strings. */
const at = (path: string) => localizedPath(testLocale, path);
const encoded = (path: string) => encodeURIComponent(at(path));
const clock = { now: Date.now() };
let stub: AuthStub;
let restoreEnv: () => void = () => undefined;
let api: string;
let counter = 0;

beforeAll(async () => {
  stub = createAuthStub({ now: () => clock.now, controlEnabled: true });
  const address = await stub.listen(0, '127.0.0.1');
  api = `http://127.0.0.1:${String(address.port)}`;
  restoreEnv = setEnv({ AUTH_API_URL: api, SESSION_SECRET: SECRET.toString('base64url') });
});
afterAll(async () => {
  restoreEnv();
  await stub.close();
});
beforeEach(() => {
  clock.now = Date.now();
  request.reset();
  request.headers.set('x-request-id', 'req-integration-1');
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

const stubCall = async (path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const response = await fetch(`${api}${path}`, {
    method: body === undefined && !path.startsWith('/__stub') ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? null : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? (JSON.parse(text) as Record<string, string>) : {},
  };
};
const expireAccessTokens = () => stubCall('/__stub/access-tokens/expire');

/** A browser applies Set-Cookie independently of which request started first. */
function deliver(writes: typeof request.written) {
  for (const [name, { value, options }] of writes) {
    if (options.maxAge === 0) request.cookies.delete(name);
    else request.cookies.set(name, value);
  }
}

async function newUser() {
  counter += 1;
  const user = {
    displayName: `User ${String(counter)}`,
    email: `user${String(counter)}-${String(Date.now())}@example.com`,
    password: 'correct-horse-battery',
  };
  const target = await redirectTarget(() => register({ ...user, returnTo: at('/account') }));
  expect(target).toBe(at('/account'));
  const session = await readSession();
  expect(session).not.toBeNull();
  return { ...user, session: session! };
}

const get = (path: string, headers: Record<string, string> = {}) =>
  new Request(`http://localhost:3000${path}`, {
    headers: { 'x-request-id': 'req-route-1', ...headers },
  });

describe('sign-in Server Action', () => {
  it('sets an encrypted __Host- session cookie and redirects to the requested page', async () => {
    const target = await redirectTarget(() =>
      signIn({ email: DEMO_USER.email, password: DEMO_USER.password, returnTo: '/account' }),
    );
    expect(target).toBe('/account');
    const [generation] = (request.cookies.get(SESSION_COOKIE) ?? '').split('.');
    const credential = `${SESSION_COOKIE}-${generation ?? ''}`;
    const written = request.written.get(credential);
    expect(request.written.get(SESSION_COOKIE)?.options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    });
    expect(SESSION_COOKIE).toBe(`__Host-${site.cookiePrefix}-session`);
    expect(written?.options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    });
    expect(written?.value).not.toContain('at_');
    const session = decodeSession(written?.value, SECRET, credential);
    expect(session?.accessToken).toMatch(/^at_/);
  });

  it('never redirects off-site', async () => {
    const target = await redirectTarget(() =>
      signIn({ email: DEMO_USER.email, password: DEMO_USER.password, returnTo: '//evil.example' }),
    );
    expect(target).toBe('/');
  });

  it('reports invalid credentials without setting a cookie', async () => {
    const result = await signIn({ email: DEMO_USER.email, password: 'wrong-password' });
    expect(result).toEqual({ status: 'error', failure: 'invalidCredentials' });
    expect(request.written.size).toBe(0);
  });

  it('validates on the server before calling the API', async () => {
    const result = await signIn({ email: 'not-an-email', password: '' });
    expect(result).toEqual({
      status: 'invalid',
      fieldErrors: { email: 'emailInvalid', password: 'passwordRequired' },
    });
  });

  it('reports rate limiting from the API', async () => {
    const email = `limited-${String(Date.now())}@example.com`;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await signIn({ email, password: 'wrong-password' });
    }
    expect(await signIn({ email, password: 'wrong-password' })).toEqual({
      status: 'error',
      failure: 'rateLimited',
    });
  });
});

describe('registration', () => {
  it('creates the account and signs in', async () => {
    const user = await newUser();
    const me = await stubCall('/v1/users/me', undefined, {
      authorization: `Bearer ${user.session.accessToken}`,
    });
    expect(me.body).toMatchObject({ email: user.email, displayName: user.displayName });
  });

  it('maps server password validation to a localized field key', async () => {
    expect(
      await register({
        email: 'common-password@example.com',
        displayName: 'Common Password',
        password: 'password1234',
      }),
    ).toEqual({ status: 'invalid', fieldErrors: { password: 'passwordCommon' } });
    expect(await readSession()).toBeNull();
  });

  it('reports a taken email on the field', async () => {
    const user = await newUser();
    request.reset();
    const result = await register({ ...user, displayName: 'Again' });
    expect(result).toEqual({ status: 'invalid', fieldErrors: { email: 'emailTaken' } });
  });
});

describe('account isolation', () => {
  it('revokes the previous account’s token family when another account signs in', async () => {
    const alice = await newUser();
    const bob = await newUser();
    const current = await readSession();
    expect(current?.userId).toBe(bob.session.userId);
    expect(current?.userId).not.toBe(alice.session.userId);
    const reuse = await stubCall('/v1/auth/sessions/refresh', {
      refreshToken: alice.session.refreshToken,
    });
    expect(reuse).toMatchObject({ status: 401, body: { code: 'REFRESH_TOKEN_INVALID' } });
  });

  it('keys client state by an opaque account scope', async () => {
    const anonymous = await AccountBoundary({ children: 'content' });
    expect(anonymous.key).toBe('anonymous');
    const user = await newUser();
    const signedIn = await AccountBoundary({ children: 'content' });
    expect(signedIn.key).toBe(accountScope(user.session.userId));
  });
});

describe('sign-out Server Action', () => {
  it('revokes the token family, clears the cookie and goes to the localized home page', async () => {
    const user = await newUser();
    const form = new FormData();
    form.set('locale', testLocale);
    expect(await redirectTarget(() => signOut(form))).toBe(at('/'));
    expect(await readSession()).toBeNull();
    expect(request.written.get(SESSION_COOKIE)?.options.maxAge).toBe(0);
    const reuse = await stubCall('/v1/auth/sessions/refresh', {
      refreshToken: user.session.refreshToken,
    });
    expect(reuse.status).toBe(401);
  });

  it('is safe without a session and ignores unknown locales', async () => {
    const form = new FormData();
    form.set('locale', 'xx');
    expect(await redirectTarget(() => signOut(form))).toBe('/');
  });
});

describe('GET /api/auth/session (refresh inside a Route Handler)', () => {
  it('returns the user without a refresh while the access token is valid', async () => {
    const user = await newUser();
    const calls = stub.state.refreshCalls;
    const response = await handleSessionRequest(get('/api/auth/session'));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ displayName: user.displayName });
    expect(stub.state.refreshCalls).toBe(calls);
  });

  it('refreshes once for concurrent requests with an expired token, then answers both', async () => {
    const user = await newUser();
    await expireAccessTokens();
    // The cookie still claims a valid token, so the first API call fails with
    // ACCESS_TOKEN_INVALID and the single retry boundary refreshes.
    const calls = stub.state.refreshCalls;
    const [first, second] = await Promise.all([
      isolatedRequest(request.cookies, () => handleSessionRequest(get('/api/auth/session'))),
      isolatedRequest(request.cookies, () => handleSessionRequest(get('/api/auth/session'))),
    ]);
    expect([first.response.status, second.response.status]).toEqual([200, 200]);
    expect(stub.state.refreshCalls).toBe(calls + 1);
    expect(first.written.size + second.written.size).toBe(1);
    deliver(first.written);
    deliver(second.written);
    const refreshed = await readSession();
    expect(refreshed?.refreshToken).not.toBe(user.session.refreshToken);
    expect(refreshed?.userId).toBe(user.session.userId);
  });

  it('refreshes up front when the cookie says the access token expired', async () => {
    const user = await newUser();
    const expired: Session = { ...user.session, accessTokenExpiresAt: new Date(0).toISOString() };
    await writeRefreshedSession(expired, user.session.generation);
    const response = await handleSessionRequest(get('/api/auth/session'));
    expect(response.status).toBe(200);
    expect((await readSession())?.accessToken).not.toBe(user.session.accessToken);
  });

  it('reports a superseded request as a recoverable conflict without mutating cookies', async () => {
    const user = await newUser();
    await stubCall('/v1/auth/sessions/refresh', { refreshToken: user.session.refreshToken });
    await writeRefreshedSession(
      { ...user.session, accessTokenExpiresAt: new Date(0).toISOString() },
      user.session.generation,
    );
    const losing = await isolatedRequest(request.cookies, () =>
      handleSessionRequest(get('/api/auth/session')),
    );
    expect(losing.response.status).toBe(409);
    expect(await losing.response.json()).toMatchObject({ code: 'REFRESH_TOKEN_SUPERSEDED' });
    expect(losing.written.size).toBe(0);
  });

  it('answers 401 Problem Details without a session', async () => {
    const response = await handleSessionRequest(get('/api/auth/session'));
    expect(response.status).toBe(401);
    expect(response.headers.get('content-type')).toBe('application/problem+json');
    expect(await response.json()).toMatchObject({
      code: 'UNAUTHENTICATED',
      requestId: 'req-route-1',
    });
  });
});

describe('GET /api/auth/refresh (Server Component redirect target)', () => {
  const location = (response: Response) => response.headers.get('location');

  it('rotates an expired session, sets the cookie and returns to the page', async () => {
    const user = await newUser();
    const expired: Session = { ...user.session, accessTokenExpiresAt: new Date(0).toISOString() };
    await writeRefreshedSession(expired, user.session.generation);
    const response = await handleRefreshRequest(
      get(`/api/auth/refresh?returnTo=${encoded('/account')}`),
    );
    expect(response.status).toBe(303);
    expect(location(response)).toBe(at('/account'));
    expect((await readSession())?.refreshToken).not.toBe(user.session.refreshToken);
  });

  it('returns immediately when another request already refreshed', async () => {
    await newUser();
    const calls = stub.state.refreshCalls;
    const response = await handleRefreshRequest(get('/api/auth/refresh?returnTo=%2Faccount'));
    expect(location(response)).toBe('/account');
    expect(stub.state.refreshCalls).toBe(calls);
  });

  it('refreshes a token the API rejected before its expiry instead of looping', async () => {
    const user = await newUser();
    await expireAccessTokens(); // revoked upstream; the cookie still says it is valid
    const response = await handleRefreshRequest(get('/api/auth/refresh?returnTo=%2Faccount'));
    expect(location(response)).toBe('/account');
    const next = await readSession();
    expect(next?.refreshToken).not.toBe(user.session.refreshToken);
    // The page the browser returns to now renders instead of redirecting here again.
    request.headers.set('x-request-path', '/account');
    await expect(requireUser()).resolves.toMatchObject({ email: user.email });
  });

  it('ends the session when even the refreshed token is rejected', async () => {
    await newUser();
    const reject = vi.spyOn(getAuthApi(), 'getCurrentUser').mockRejectedValue(
      new AppError({
        code: 'ACCESS_TOKEN_INVALID',
        status: 401,
        message: 'Invalid access token',
      }),
    );
    const response = await handleRefreshRequest(get('/api/auth/refresh?returnTo=%2Faccount'));
    reject.mockRestore();
    expect(location(response)).toBe('/sign-in?returnTo=%2Faccount');
    expect(await readSession()).toBeNull();
  });

  it('sends a visitor without a session to the localized sign-in page', async () => {
    const response = await handleRefreshRequest(
      get(`/api/auth/refresh?returnTo=${encoded('/account')}`),
    );
    expect(location(response)).toBe(`${at('/sign-in')}?returnTo=${encoded('/account')}`);
  });

  it('ignores off-site return targets', async () => {
    const response = await handleRefreshRequest(
      get('/api/auth/refresh?returnTo=https%3A%2F%2Fevil.example'),
    );
    expect(location(response)).toBe('/sign-in');
  });

  it('on SUPERSEDED redirects back once, then succeeds with the winner’s cookie', async () => {
    const user = await newUser();
    // Another request (another tab, another server instance) rotated the token first.
    const winner = await stubCall('/v1/auth/sessions/refresh', {
      refreshToken: user.session.refreshToken,
    });
    const stale: Session = { ...user.session, accessTokenExpiresAt: new Date(0).toISOString() };
    await writeRefreshedSession(stale, user.session.generation);
    const first = await handleRefreshRequest(get('/api/auth/refresh?returnTo=%2Faccount'));
    expect(location(first)).toBe('/api/auth/refresh?returnTo=%2Faccount&retried=1');
    // The browser now sends the cookie the winning response set.
    const winnerSession: Session = { ...user.session, ...winner.body };
    await writeRefreshedSession(winnerSession, user.session.generation);
    const second = await handleRefreshRequest(
      get('/api/auth/refresh?returnTo=%2Faccount&retried=1'),
    );
    expect(location(second)).toBe('/account');
  });

  it('ends the redirect after one follow-up without retrying the old token', async () => {
    const user = await newUser();
    await stubCall('/v1/auth/sessions/refresh', { refreshToken: user.session.refreshToken });
    const stale = { ...user.session, accessTokenExpiresAt: new Date(0).toISOString() };
    await writeRefreshedSession(stale, user.session.generation);
    const calls = stub.state.refreshCalls;
    const retry = await isolatedRequest(request.cookies, () =>
      handleRefreshRequest(get('/api/auth/refresh?returnTo=%2Faccount&retried=1')),
    );
    expect(location(retry.response)).toBe('/sign-in?returnTo=%2Faccount');
    expect(retry.written.size).toBe(0);
    expect(stub.state.refreshCalls).toBe(calls);
  });

  it('gives a tab one more follow-up when its cookie lags behind this process’s rotation', async () => {
    await newUser();
    await expireAccessTokens();
    const before = new Map(request.cookies);
    const url = '/api/auth/refresh?returnTo=%2Faccount';
    const winner = await isolatedRequest(before, () => handleRefreshRequest(get(url)));
    expect(location(winner.response)).toBe('/account');
    const waiter = await isolatedRequest(before, () => handleRefreshRequest(get(url)));
    expect(location(waiter.response)).toBe(`${url}&retried=1`);
    const calls = stub.state.refreshCalls;

    // The follow-up left before the browser stored the winner's cookie.
    const lagging = await isolatedRequest(before, () =>
      handleRefreshRequest(get(`${url}&retried=1`)),
    );
    expect(location(lagging.response)).toBe(`${url}&retried=2`);
    expect(lagging.written.size).toBe(0);
    const last = await isolatedRequest(before, () => handleRefreshRequest(get(`${url}&retried=2`)));
    expect(location(last.response)).toBe('/sign-in?returnTo=%2Faccount');
    expect(stub.state.refreshCalls).toBe(calls);

    deliver(winner.written);
    const caughtUp = await handleRefreshRequest(get(`${url}&retried=2`));
    expect(location(caughtUp)).toBe('/account');
  });

  it('on REUSED (after the grace window) retires the credential; the family is revoked', async () => {
    const user = await newUser();
    const rotated = await stubCall('/v1/auth/sessions/refresh', {
      refreshToken: user.session.refreshToken,
    });
    clock.now += 11_000;
    const stale: Session = { ...user.session, accessTokenExpiresAt: new Date(0).toISOString() };
    await writeRefreshedSession(stale, user.session.generation);
    const response = await handleRefreshRequest(get('/api/auth/refresh?returnTo=%2Faccount'));
    expect(location(response)).toBe('/sign-in?returnTo=%2Faccount');
    expect(await readSession()).toBeNull();
    const victim = await stubCall('/v1/auth/sessions/refresh', {
      refreshToken: rotated.body.refreshToken,
    });
    expect(victim.body.code).toBe('REFRESH_TOKEN_INVALID');
  });
});

describe('session selector', () => {
  it('selects a credential only with a selector this server issued', async () => {
    const user = await newUser();
    const selector = request.cookies.get(SESSION_COOKIE) ?? '';
    const [generation = '', mac = ''] = selector.split('.');
    expect(generation).toMatch(/^[A-Za-z0-9_-]{22}$/);
    const flipped = `${mac.startsWith('A') ? 'B' : 'A'}${mac.slice(1)}`;
    for (const forged of [
      generation,
      `${generation}.${flipped}`,
      `${generation}.`,
      `${selector}x`,
    ]) {
      request.cookies.set(SESSION_COOKIE, forged);
      expect(await readSession()).toBeNull();
    }
    request.cookies.set(SESSION_COOKIE, selector);
    expect((await readSession())?.userId).toBe(user.session.userId);
  });

  it('expires credentials of other generations, but never the selector', async () => {
    const user = await newUser();
    const stale = `${SESSION_COOKIE}-${'s'.repeat(22)}`;
    request.cookies.set(stale, 'inert');
    request.cookies.set(`${stale}-ended-abc`, '1');
    request.written.clear();
    expect((await handleSessionRequest(get('/api/auth/session'))).status).toBe(200);
    expect(request.written.get(stale)?.options.maxAge).toBe(0);
    expect(request.written.get(`${stale}-ended-abc`)?.options.maxAge).toBe(0);
    expect(request.written.has(SESSION_COOKIE)).toBe(false);
    expect((await readSession())?.userId).toBe(user.session.userId);

    // Signed out (no valid selector): every leftover credential cookie is expired.
    request.cookies.set(SESSION_COOKIE, 'not-a-selector');
    request.cookies.set(stale, 'inert');
    request.written.clear();
    expect((await handleSessionRequest(get('/api/auth/session'))).status).toBe(401);
    expect(request.written.get(stale)?.options.maxAge).toBe(0);
    expect(request.written.has(SESSION_COOKIE)).toBe(false);
  });
});

describe('browser response ordering', () => {
  it.each(['sign-out', 'account switch'])(
    'ignores an old refresh response after %s',
    async (change) => {
      const old = await newUser();
      await expireAccessTokens();
      const pending = await isolatedRequest(request.cookies, () =>
        handleRefreshRequest(get('/api/auth/refresh?returnTo=%2Faccount')),
      );
      expect(pending.response.headers.get('location')).toBe('/account');
      expect(pending.written.size).toBe(1);
      expect(pending.written.has(SESSION_COOKIE)).toBe(false);

      const replacement = change === 'sign-out' ? null : await newUser();
      if (!replacement) await redirectTarget(() => signOut(new FormData()));
      deliver(pending.written);
      expect((await readSession())?.userId ?? null).toBe(replacement?.session.userId ?? null);

      request.written.clear();
      const lookup = await handleSessionRequest(get('/api/auth/session'));
      expect(lookup.status).toBe(replacement ? 200 : 401);
      if (replacement)
        expect(await lookup.json()).toMatchObject({ id: replacement.session.userId });
      // The inert credential the late response left behind is expired; the active one is kept.
      const [inert] = pending.written.keys();
      expect(request.written.get(inert ?? '')?.options.maxAge).toBe(0);
      expect([...request.written.values()].every(({ options }) => options.maxAge === 0)).toBe(true);
      expect((await readSession())?.userId ?? null).toBe(replacement?.session.userId ?? null);
      const reuse = await stubCall('/v1/auth/sessions/refresh', {
        refreshToken: old.session.refreshToken,
      });
      expect(reuse.body.code).toBe('REFRESH_TOKEN_INVALID');
    },
  );

  it('an independent losing coordinator cannot erase the winning credential', async () => {
    const user = await newUser();
    const incoming = new Map(request.cookies);
    const calls = stub.state.refreshCalls;
    const winner = await isolatedRequest(incoming, () =>
      refreshStoredSession(user.session, null, createRefreshCoordinator()),
    );
    deliver(winner.written);

    const loser = await isolatedRequest(incoming, async () => {
      await expect(
        refreshStoredSession(user.session, null, createRefreshCoordinator()),
      ).rejects.toBeInstanceOf(SessionSupersededError);
    });
    expect(stub.state.refreshCalls).toBe(calls + 2);
    expect(loser.written.size).toBe(0);
    deliver(loser.written);
    expect((await readSession())?.refreshToken).toBe(winner.response.session.refreshToken);
  });

  it('a terminal response retires only the credential sent by that request', async () => {
    const user = await newUser();
    const incoming = new Map(request.cookies);
    const winner = await isolatedRequest(incoming, () =>
      refreshStoredSession(user.session, null, createRefreshCoordinator()),
    );
    deliver(winner.written);
    // An independent coordinator reaches the API after its grace period.
    clock.now += 11_000;
    const loser = await isolatedRequest(incoming, async () => {
      await expect(
        refreshStoredSession(user.session, null, createRefreshCoordinator()),
      ).rejects.toBeInstanceOf(SessionEndedError);
      expect(await readSession()).toBeNull();
    });
    deliver(loser.written);
    expect((await readSession())?.refreshToken).toBe(winner.response.session.refreshToken);
  });

  it('normalizes the final redirect destination to a same-origin path', async () => {
    await newUser();
    const url = new URL('/api/auth/refresh', 'http://localhost:3000');
    url.searchParams.set('returnTo', '/a/%2e%2e//outside.example/path');
    const response = await handleRefreshRequest(new Request(url));
    expect(new URL(response.headers.get('location') ?? '/bad', url).href).toBe(
      'http://localhost:3000/',
    );
  });
});

describe('requireUser (Server Components never refresh)', () => {
  it('returns the current user for a valid session', async () => {
    const user = await newUser();
    await expect(requireUser()).resolves.toMatchObject({ email: user.email });
  });

  it('redirects to the localized sign-in page without a session', async () => {
    request.headers.set('x-request-path', at('/account'));
    expect(await redirectTarget(requireUser)).toBe(
      `${at('/sign-in')}?returnTo=${encoded('/account')}`,
    );
  });

  it('redirects to the refresh Route Handler for an expired or rejected token', async () => {
    const user = await newUser();
    request.headers.set('x-request-path', '/account');
    const writes = request.written.size;
    await expireAccessTokens();
    expect(await redirectTarget(requireUser)).toBe('/api/auth/refresh?returnTo=%2Faccount');
    const expired: Session = { ...user.session, accessTokenExpiresAt: new Date(0).toISOString() };
    await writeRefreshedSession(expired, user.session.generation);
    expect(await redirectTarget(requireUser)).toBe('/api/auth/refresh?returnTo=%2Faccount');
    expect(request.written.size).toBe(writes);
  });
});
