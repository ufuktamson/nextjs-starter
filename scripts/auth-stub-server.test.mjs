import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { createAuthStub, DEMO_USER } from './auth-stub-server.mjs';

let stub;
let base;
let clock;

async function start(options = {}) {
  clock = { now: Date.parse('2026-12-10T12:00:00Z') };
  stub = createAuthStub({ now: () => clock.now, ...options });
  const address = await stub.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${address.port}`;
}

async function call(method, path, body, headers = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : undefined,
    type: response.headers.get('content-type'),
    requestId: response.headers.get('x-request-id'),
  };
}

const signIn = () =>
  call('POST', '/v1/auth/sessions', { email: DEMO_USER.email, password: DEMO_USER.password });
const refresh = (refreshToken) => call('POST', '/v1/auth/sessions/refresh', { refreshToken });
const me = (accessToken) =>
  call('GET', '/v1/users/me', undefined, { authorization: `Bearer ${accessToken}` });

beforeEach(() => start());
afterEach(() => stub.close());

describe('createSession', () => {
  it('signs in and returns a token pair', async () => {
    const response = await signIn();
    assert.equal(response.status, 201);
    assert.equal(response.body.tokenType, 'Bearer');
    for (const key of [
      'accessToken',
      'refreshToken',
      'accessTokenExpiresAt',
      'refreshTokenExpiresAt',
    ]) {
      assert.equal(typeof response.body[key], 'string', key);
    }
    assert.equal((await me(response.body.accessToken)).body.email, DEMO_USER.email);
  });

  it('rejects wrong credentials with Problem Details', async () => {
    const response = await call('POST', '/v1/auth/sessions', {
      email: DEMO_USER.email,
      password: 'wrong',
      deviceName: 'test',
    });
    assert.equal(response.status, 401);
    assert.equal(response.body.code, 'INVALID_CREDENTIALS');
    assert.equal(response.type, 'application/problem+json');
  });

  it('validates the body and echoes the request id', async () => {
    const response = await call(
      'POST',
      '/v1/auth/sessions',
      { email: 'nope' },
      { 'x-request-id': 'req-1' },
    );
    assert.equal(response.status, 422);
    assert.equal(response.body.code, 'VALIDATION_ERROR');
    assert.deepEqual(
      response.body.errors.map((error) => error.field),
      ['email', 'password'],
    );
    assert.equal(response.requestId, 'req-1');
  });

  it('rate limits repeated failures', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      assert.equal(
        (await call('POST', '/v1/auth/sessions', { email: 'x@y.zz', password: 'bad' })).status,
        401,
      );
    }
    const limited = await call('POST', '/v1/auth/sessions', { email: 'x@y.zz', password: 'bad' });
    assert.equal(limited.status, 429);
    assert.equal(limited.body.code, 'RATE_LIMITED');
  });
});

describe('refreshSession', () => {
  it('rotates the refresh token', async () => {
    const first = (await signIn()).body;
    const rotated = await refresh(first.refreshToken);
    assert.equal(rotated.status, 200);
    assert.notEqual(rotated.body.refreshToken, first.refreshToken);
    assert.equal((await me(rotated.body.accessToken)).status, 200);
  });

  it('lets exactly one of several concurrent refreshes win', async () => {
    const { refreshToken } = (await signIn()).body;
    const results = await Promise.all([
      refresh(refreshToken),
      refresh(refreshToken),
      refresh(refreshToken),
    ]);
    const statuses = results.map((result) => result.status).sort();
    assert.deepEqual(statuses, [200, 401, 401]);
    for (const result of results.filter((entry) => entry.status === 401)) {
      assert.equal(result.body.code, 'REFRESH_TOKEN_SUPERSEDED');
    }
  });

  it('answers SUPERSEDED within the grace window without revoking the family', async () => {
    const first = (await signIn()).body;
    const second = (await refresh(first.refreshToken)).body;
    clock.now += 9_000;

    const replay = await refresh(first.refreshToken);
    assert.equal(replay.status, 401);
    assert.equal(replay.body.code, 'REFRESH_TOKEN_SUPERSEDED');
    assert.equal(replay.body.accessToken, undefined);
    assert.equal((await refresh(second.refreshToken)).status, 200);
  });

  it('answers REUSED after the grace window and revokes the whole family', async () => {
    const first = (await signIn()).body;
    const second = (await refresh(first.refreshToken)).body;
    clock.now += 11_000;

    const reuse = await refresh(first.refreshToken);
    assert.equal(reuse.status, 401);
    assert.equal(reuse.body.code, 'REFRESH_TOKEN_REUSED');
    const afterRevocation = await refresh(second.refreshToken);
    assert.equal(afterRevocation.body.code, 'REFRESH_TOKEN_INVALID');
  });

  it('rejects unknown and expired tokens as INVALID', async () => {
    assert.equal((await refresh('rt_unknown')).body.code, 'REFRESH_TOKEN_INVALID');
    const { refreshToken } = (await signIn()).body;
    clock.now += 31 * 24 * 3600 * 1000;
    assert.equal((await refresh(refreshToken)).body.code, 'REFRESH_TOKEN_INVALID');
  });
});

describe('revokeSession', () => {
  it('revokes the family and is idempotent', async () => {
    const { refreshToken } = (await signIn()).body;
    assert.equal((await call('POST', '/v1/auth/sessions/revoke', { refreshToken })).status, 204);
    assert.equal((await call('POST', '/v1/auth/sessions/revoke', { refreshToken })).status, 204);
    assert.equal(
      (await call('POST', '/v1/auth/sessions/revoke', { refreshToken: 'rt_unknown' })).status,
      204,
    );
    assert.equal((await refresh(refreshToken)).body.code, 'REFRESH_TOKEN_INVALID');
  });

  it('validates the body', async () => {
    assert.equal((await call('POST', '/v1/auth/sessions/revoke', {})).status, 422);
  });
});

describe('getCurrentUser', () => {
  it('rejects missing, unknown and expired access tokens', async () => {
    assert.equal((await call('GET', '/v1/users/me')).body.code, 'ACCESS_TOKEN_INVALID');
    assert.equal((await me('at_unknown')).body.code, 'ACCESS_TOKEN_INVALID');
    const { accessToken } = (await signIn()).body;
    clock.now += 901_000;
    assert.equal((await me(accessToken)).status, 401);
  });
});

describe('registerUser', () => {
  it('creates an account that can sign in', async () => {
    const created = await call('POST', '/v1/users', {
      email: 'Ada@Example.com',
      password: 'correct horse',
      displayName: 'Ada',
    });
    assert.equal(created.status, 201);
    assert.deepEqual(created.body.roles, ['user']);
    const session = await call('POST', '/v1/auth/sessions', {
      email: 'ada@example.com',
      password: 'correct horse',
    });
    assert.equal(session.status, 201);
  });

  it('rejects duplicates and invalid input', async () => {
    const duplicate = await call('POST', '/v1/users', {
      ...DEMO_USER,
      password: 'long enough now',
    });
    assert.equal(duplicate.body.code, 'EMAIL_TAKEN');
    const invalid = await call('POST', '/v1/users', {
      email: 'a@b.co',
      password: 'elevenchars',
      displayName: '',
    });
    assert.equal(invalid.status, 422);
  });

  it('returns 404 when registration is disabled', async () => {
    await stub.close();
    await start({ registrationEnabled: false });
    assert.equal(
      (
        await call('POST', '/v1/users', {
          email: 'a@b.co',
          password: 'long enough now',
          displayName: 'A',
        })
      ).status,
      404,
    );
  });
});

it('answers unknown routes with 404 Problem Details', async () => {
  const response = await call('GET', '/v1/nothing');
  assert.equal(response.status, 404);
  assert.equal(response.body.code, 'NOT_FOUND');
});

describe('control endpoint', () => {
  it('is absent unless enabled', async () => {
    const response = await call('POST', '/__stub/access-tokens/expire');
    assert.equal(response.status, 404);
  });

  it('expires issued access tokens when enabled', async () => {
    await stub.close();
    await start({ controlEnabled: true });
    const { body: pair } = await signIn();
    assert.equal((await me(pair.accessToken)).status, 200);
    assert.equal((await call('POST', '/__stub/access-tokens/expire')).status, 204);
    const expired = await me(pair.accessToken);
    assert.equal(expired.status, 401);
    assert.equal(expired.body.code, 'ACCESS_TOKEN_INVALID');
    assert.equal((await refresh(pair.refreshToken)).status, 200);
  });
});
