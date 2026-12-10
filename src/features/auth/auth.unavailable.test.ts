// The auth module when the API refuses registration or cannot be reached.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { nextHeadersMock, request, setEnv } from '@/test/next-request';

import { createAuthStub, type AuthStub } from '../../../scripts/auth-stub-server.mjs';
import { handleRefreshRequest, handleSessionRequest } from './server';
import { register, signIn } from './server/actions';
import { encodeSession } from './server/session-codec';
import { readSession, SESSION_COOKIE } from './server/session-store';

vi.mock('next/headers', () => nextHeadersMock);

const SECRET = Buffer.alloc(32, 5);
let stub: AuthStub;
let restoreEnv: () => void = () => undefined;

beforeAll(async () => {
  stub = createAuthStub({ registrationEnabled: false });
  const address = await stub.listen(0, '127.0.0.1');
  restoreEnv = setEnv({
    AUTH_API_URL: `http://127.0.0.1:${String(address.port)}`,
    SESSION_SECRET: SECRET.toString('base64url'),
  });
});
afterAll(async () => {
  restoreEnv();
  await stub.close();
});
beforeEach(() => {
  request.reset();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('when registration is disabled (404)', () => {
  it('tells the user registration is unavailable', async () => {
    const result = await register({
      displayName: 'Ada',
      email: 'ada@example.com',
      password: 'correct-horse-battery',
    });
    expect(result).toEqual({ status: 'error', failure: 'registrationDisabled' });
  });
});

describe('when the API is unreachable', () => {
  beforeAll(() => stub.close());

  it('reports sign-in as unavailable', async () => {
    expect(await signIn({ email: 'demo@example.com', password: 'demo-password' })).toEqual({
      status: 'error',
      failure: 'unavailable',
    });
  });

  it('keeps the session and explains on the sign-in page when refresh is impossible', async () => {
    const session = {
      accessToken: 'at_x',
      accessTokenExpiresAt: new Date(0).toISOString(),
      refreshToken: 'rt_x',
      refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      userId: 'user-x',
    };
    request.cookies.set(SESSION_COOKIE, encodeSession(session, SECRET, SESSION_COOKIE));
    const response = await handleRefreshRequest(
      new Request('http://localhost:3000/api/auth/refresh?returnTo=%2Faccount'),
    );
    expect(response.headers.get('location')).toBe(
      '/sign-in?returnTo=%2Faccount&reason=unavailable',
    );
    expect(await readSession()).toEqual(session);
  });

  it('answers 503 from the session Route Handler, without internal detail', async () => {
    const session = {
      accessToken: 'at_x',
      accessTokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
      refreshToken: 'rt_x',
      refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      userId: 'user-x',
    };
    request.cookies.set(SESSION_COOKIE, encodeSession(session, SECRET, SESSION_COOKIE));
    const response = await handleSessionRequest(
      new Request('http://localhost:3000/api/auth/session'),
    );
    expect(response.status).toBe(503);
    // 5xx bodies carry only the generic code (logging-and-error-handling.md).
    expect(await response.json()).toEqual({
      type: 'about:blank',
      title: 'Internal error',
      status: 503,
      code: 'INTERNAL_ERROR',
    });
  });
});
