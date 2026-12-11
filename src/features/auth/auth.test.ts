import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TokenPair } from './api/types';
import { readAuthConfig } from './config';
import { refreshPath, signInPath } from './paths';
import { localeOfPath, safeReturnTo } from './return-to';
import { registerSchema, signInSchema } from './schemas';
import { createRefreshCoordinator } from './server/refresh-coordinator';
import {
  accountScope,
  decodeSession,
  encodeSession,
  isAccessTokenExpired,
  type Session,
} from './server/session-codec';

const secret = Buffer.alloc(32, 7);
const COOKIE = '__Host-test-session';
const session: Session = {
  accessToken: 'at_1',
  accessTokenExpiresAt: '2026-12-10T12:15:00.000Z',
  refreshToken: 'rt_1',
  refreshTokenExpiresAt: '2027-01-09T12:00:00.000Z',
  userId: 'user-1',
};

describe('session cookie codec', () => {
  it('round-trips a session and never stores tokens in clear text', () => {
    const value = encodeSession(session, secret, COOKIE);
    expect(value).toMatch(/^v1\.[\w-]+\.[\w-]+$/);
    expect(value).not.toContain('at_1');
    expect(decodeSession(value, secret, COOKIE)).toEqual(session);
  });

  it('uses a fresh IV per encoding', () => {
    expect(encodeSession(session, secret, COOKIE)).not.toBe(encodeSession(session, secret, COOKIE));
  });

  it('rejects tampered values', () => {
    const value = encodeSession(session, secret, COOKIE);
    const [version, iv, payload = ''] = value.split('.');
    const flipped = `${payload.slice(0, 5)}${payload[5] === 'A' ? 'B' : 'A'}${payload.slice(6)}`;
    expect(decodeSession(`${version}.${iv}.${flipped}`, secret, COOKIE)).toBeNull();
  });

  it('rejects another key, another cookie name and malformed values', () => {
    const value = encodeSession(session, secret, COOKIE);
    expect(decodeSession(value, Buffer.alloc(32, 8), COOKIE)).toBeNull();
    expect(decodeSession(value, secret, '__Host-other')).toBeNull();
    for (const bad of [
      undefined,
      '',
      'v2.a.b',
      'v1.a',
      'v1.a.b.c',
      'v1.AAAA.AAAA',
      `${value}x.y`,
    ]) {
      expect(decodeSession(bad, secret, COOKIE)).toBeNull();
    }
  });

  it('rejects a decryptable payload without the session fields', () => {
    const partial = { ...session, userId: '' };
    expect(decodeSession(encodeSession(partial, secret, COOKIE), secret, COOKIE)).toBeNull();
  });

  it('treats the access token as expired ten seconds early', () => {
    const expiry = Date.parse(session.accessTokenExpiresAt);
    expect(isAccessTokenExpired(session, expiry - 11_000)).toBe(false);
    expect(isAccessTokenExpired(session, expiry - 9_000)).toBe(true);
  });

  it('derives a stable, opaque account scope per user', () => {
    expect(accountScope('user-1')).toBe(accountScope('user-1'));
    expect(accountScope('user-1')).not.toBe(accountScope('user-2'));
    expect(accountScope('user-1')).not.toContain('user-1');
  });
});

describe('refresh coordinator', () => {
  const pair = (id: string): TokenPair => ({
    accessToken: `at_${id}`,
    accessTokenExpiresAt: '2026-12-10T12:15:00.000Z',
    refreshToken: `rt_${id}`,
    refreshTokenExpiresAt: '2027-01-09T12:00:00.000Z',
    tokenType: 'Bearer',
  });

  it('runs one refresh for concurrent callers with the same token', async () => {
    const coordinator = createRefreshCoordinator();
    let release: (value: TokenPair) => void = () => undefined;
    const call = vi.fn(() => new Promise<TokenPair>((resolve) => (release = resolve)));
    const results = Promise.all([
      coordinator.refresh('rt_old', call),
      coordinator.refresh('rt_old', call),
      coordinator.refresh('rt_old', call),
    ]);
    release(pair('new'));
    const [first, second, third] = await results;
    expect(call).toHaveBeenCalledTimes(1);
    expect([first, second, third]).toEqual([
      { pair: pair('new'), ownsWrite: true },
      { pair: pair('new'), ownsWrite: false },
      { pair: pair('new'), ownsWrite: false },
    ]);
  });

  it('gives late callers with the old token the rotated pair for ten seconds only', async () => {
    let now = 0;
    const coordinator = createRefreshCoordinator(() => now);
    const call = vi.fn((token: string) => Promise.resolve(pair(`${token}-${String(now)}`)));
    const first = await coordinator.refresh('rt_old', call);
    now = 9_000;
    expect(await coordinator.refresh('rt_old', call)).toEqual({
      pair: first.pair,
      ownsWrite: false,
    });
    now = 10_001;
    expect((await coordinator.refresh('rt_old', call)).pair).not.toBe(first.pair);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it('never shares a result between different refresh tokens (account isolation)', async () => {
    const coordinator = createRefreshCoordinator();
    const call = (token: string) => Promise.resolve(pair(token));
    const [a, b] = await Promise.all([
      coordinator.refresh('rt_alice', call),
      coordinator.refresh('rt_bob', call),
    ]);
    expect(a.pair.accessToken).toBe('at_rt_alice');
    expect(b.pair.accessToken).toBe('at_rt_bob');
  });

  it('does not remember failures', async () => {
    const coordinator = createRefreshCoordinator();
    const failing = vi.fn(() => Promise.reject(new Error('down')));
    await expect(coordinator.refresh('rt_x', failing)).rejects.toThrow('down');
    const working = vi.fn(() => Promise.resolve(pair('ok')));
    await expect(coordinator.refresh('rt_x', working)).resolves.toMatchObject({
      pair: { accessToken: 'at_ok' },
    });
  });
});

describe('return paths', () => {
  it.each([
    ['/account', '/account'],
    ['/tr/account?tab=1#top', '/tr/account?tab=1#top'],
    ['//evil.example/path', '/'],
    ['/\\evil.example', '/'],
    ['https://evil.example', '/'],
    ['javascript:alert(1)', '/'],
    ['/account\n', '/'],
    ['/a/%2e%2e//evil.example/path', '/'],
    ['/api?foo=bar', '/'],
    ['/api/auth/refresh?returnTo=/', '/'],
    [undefined, '/'],
    [['/a', '/b'], '/'],
  ])('safeReturnTo(%j) is %j', (input, expected) => {
    expect(safeReturnTo(input)).toBe(expected);
  });

  it('reads the locale from a path', () => {
    expect(localeOfPath('/tr/account')).toBe('tr'); // @locale tr
    expect(localeOfPath('/account')).toBe('en');
    expect(localeOfPath('/')).toBe('en');
  });

  it('builds refresh and localized sign-in URLs', () => {
    expect(refreshPath('/tr/account')).toBe('/api/auth/refresh?returnTo=%2Ftr%2Faccount');
    expect(refreshPath('/account', 1)).toBe('/api/auth/refresh?returnTo=%2Faccount&retried=1');
    expect(refreshPath('/account', 2)).toBe('/api/auth/refresh?returnTo=%2Faccount&retried=2');
    expect(signInPath('en', '/')).toBe('/sign-in');
    expect(signInPath('tr', '/tr/account')).toBe('/tr/sign-in?returnTo=%2Ftr%2Faccount'); // @locale tr
    expect(signInPath('en', '/account', 'unavailable')).toBe(
      '/sign-in?returnTo=%2Faccount&reason=unavailable',
    );
  });
});

describe('auth configuration', () => {
  const productionSecret = Buffer.alloc(32, 1).toString('base64url');

  it('uses the local stub and a random per-process key in development', () => {
    const first = readAuthConfig({ NODE_ENV: 'development' });
    const second = readAuthConfig({ NODE_ENV: 'development' });
    expect(first.apiUrl).toBe('http://127.0.0.1:4010');
    expect(first.ephemeralSecret).toBe(true);
    expect(first.sessionSecret).toHaveLength(32);
    expect(second.sessionSecret.equals(first.sessionSecret)).toBe(true);
  });

  it.each([
    (key: string) => `!${key}`,
    (key: string) => `${key}=`,
    (key: string) => `${key.slice(0, -1)}F`,
    () => Buffer.alloc(32, 255).toString('base64'),
  ])('rejects noncanonical encodings', (alter) => {
    expect(() =>
      readAuthConfig({
        NODE_ENV: 'production',
        AUTH_API_URL: 'https://api.example.com',
        SESSION_SECRET: alter(productionSecret),
      }),
    ).toThrow('SESSION_SECRET');
  });

  it('requires the API URL and a secret of at least 32 bytes in production', () => {
    expect(() => readAuthConfig({ NODE_ENV: 'production' })).toThrow(
      /AUTH_API_URL.*\n.*SESSION_SECRET/s,
    );
    expect(() =>
      readAuthConfig({
        NODE_ENV: 'production',
        AUTH_API_URL: 'https://api.example.com',
        SESSION_SECRET: Buffer.alloc(16).toString('base64url'),
      }),
    ).toThrow('at least 32 bytes');
    const config = readAuthConfig({
      NODE_ENV: 'production',
      AUTH_API_URL: 'https://api.example.com',
      SESSION_SECRET: productionSecret,
    });
    expect(config).toMatchObject({ apiUrl: 'https://api.example.com', ephemeralSecret: false });
  });

  it('forwards the client address only when explicitly enabled', () => {
    expect(readAuthConfig({ NODE_ENV: 'development' }).forwardClientAddress).toBe(false);
    expect(
      readAuthConfig({ NODE_ENV: 'development', AUTH_FORWARD_CLIENT_ADDRESS: 'true' })
        .forwardClientAddress,
    ).toBe(true);
    expect(() =>
      readAuthConfig({ NODE_ENV: 'development', AUTH_FORWARD_CLIENT_ADDRESS: 'proxy' }),
    ).toThrow('AUTH_FORWARD_CLIENT_ADDRESS');
  });
});

describe('auth schemas', () => {
  it('limits passwords to 12–128 characters for registration only', async () => {
    const user = { displayName: 'Ada', email: 'ada@example.com' };
    await expect(registerSchema.validate({ ...user, password: 'x'.repeat(11) })).rejects.toThrow(
      'passwordTooShort',
    );
    await expect(registerSchema.validate({ ...user, password: 'x'.repeat(129) })).rejects.toThrow(
      'passwordTooLong',
    );
    await expect(
      registerSchema.validate({ ...user, password: 'x'.repeat(12) }),
    ).resolves.toBeTruthy();
    await expect(
      signInSchema.validate({ email: 'ada@example.com', password: 'short' }),
    ).resolves.toBeTruthy();
  });

  it('requires a valid email and a display name', async () => {
    await expect(signInSchema.validate({ email: 'nope', password: 'x' })).rejects.toThrow(
      'emailInvalid',
    );
    await expect(
      registerSchema.validate({
        displayName: ' ',
        email: 'a@example.com',
        password: 'x'.repeat(12),
      }),
    ).rejects.toThrow('displayNameRequired');
  });
});

afterEach(() => {
  vi.useRealTimers();
});
