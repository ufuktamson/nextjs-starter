import { describe, expect, it } from 'vitest';

import { buildContentSecurityPolicy, createNonce } from './csp';
import { securityHeaders } from './headers';
import { isSameOriginRequest } from './origin';

const directives = (csp: string) =>
  Object.fromEntries(
    csp.split('; ').map((entry) => {
      const [name = '', ...values] = entry.split(' ');
      return [name, values];
    }),
  );

describe('content security policy', () => {
  it('allows scripts only with the request nonce in production', () => {
    const csp = directives(buildContentSecurityPolicy({ nonce: 'abc123', development: false }));
    expect(csp['script-src']).toEqual(["'self'", "'nonce-abc123'", "'strict-dynamic'"]);
    expect(csp['style-src']).toEqual(["'self'", "'nonce-abc123'"]);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(JSON.stringify(csp)).not.toContain('unsafe-eval');
  });

  it('allows eval, websockets and unnonced overlay styles in next dev', () => {
    const csp = directives(buildContentSecurityPolicy({ nonce: 'n', development: true }));
    expect(csp['script-src']).toContain("'unsafe-eval'");
    expect(csp['connect-src']).toContain('ws:');
    expect(csp['style-src']).toEqual(["'self'", "'unsafe-inline'"]);
    expect(csp['script-src']).toContain("'nonce-n'");
    expect(csp['script-src']).not.toContain("'unsafe-inline'");
  });

  it('creates a fresh 128-bit nonce per call', () => {
    const nonce = createNonce();
    expect(Buffer.from(nonce, 'base64')).toHaveLength(16);
    expect(createNonce()).not.toBe(nonce);
  });
});

describe('static security headers', () => {
  it('include HSTS, nosniff, referrer and permissions policies', () => {
    const names = securityHeaders.map((header) => header.key);
    expect(names).toEqual(
      expect.arrayContaining([
        'Strict-Transport-Security',
        'X-Content-Type-Options',
        'Referrer-Policy',
        'Permissions-Policy',
      ]),
    );
  });
});

describe('isSameOriginRequest', () => {
  const site = 'https://app.example.com:8443';
  const post = (headers: Record<string, string>) =>
    new Request('http://internal:3000/api/example', { method: 'POST', headers });

  it('accepts the configured origin behind a reverse proxy', () => {
    expect(isSameOriginRequest(post({ origin: site, host: 'internal:3000' }), site)).toBe(true);
  });

  it.each([
    'http://app.example.com:8443',
    'https://app.example.com',
    'null',
    'https://evil.example',
  ])('rejects %s regardless of forwarded headers', (origin) => {
    expect(
      isSameOriginRequest(
        post({ origin, 'x-forwarded-host': new URL(site).host, 'x-forwarded-proto': 'https' }),
        site,
      ),
    ).toBe(false);
  });

  it('rejects a forged matching forwarded host and scheme', () => {
    expect(
      isSameOriginRequest(
        post({
          origin: 'https://evil.example',
          'x-forwarded-host': 'evil.example',
          'x-forwarded-proto': 'https',
        }),
        site,
      ),
    ).toBe(false);
  });

  it('without Origin, trusts only same-origin Fetch Metadata', () => {
    expect(isSameOriginRequest(post({ 'sec-fetch-site': 'same-origin' }), site)).toBe(true);
    expect(isSameOriginRequest(post({ 'sec-fetch-site': 'cross-site' }), site)).toBe(false);
    expect(isSameOriginRequest(post({}), site)).toBe(false);
  });
});
