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

  it('relaxes eval and websockets only for next dev', () => {
    const csp = directives(buildContentSecurityPolicy({ nonce: 'n', development: true }));
    expect(csp['script-src']).toContain("'unsafe-eval'");
    expect(csp['connect-src']).toContain('ws:');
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
  const post = (headers: Record<string, string>) =>
    new Request('http://localhost:3000/api/uploads', { method: 'POST', headers });

  it('accepts a request whose Origin matches the Host', () => {
    expect(
      isSameOriginRequest(post({ host: 'localhost:3000', origin: 'http://localhost:3000' })),
    ).toBe(true);
  });

  it('uses X-Forwarded-Host behind a reverse proxy', () => {
    expect(
      isSameOriginRequest(
        post({
          host: 'web:3000',
          'x-forwarded-host': 'app.example.com',
          origin: 'https://app.example.com',
        }),
      ),
    ).toBe(true);
  });

  it('rejects cross-site and malformed origins', () => {
    expect(
      isSameOriginRequest(post({ host: 'localhost:3000', origin: 'https://evil.example' })),
    ).toBe(false);
    expect(isSameOriginRequest(post({ host: 'localhost:3000', origin: 'null' }))).toBe(false);
    expect(isSameOriginRequest(post({ origin: 'http://localhost:3000' }))).toBe(false);
  });

  it('without Origin, trusts only same-origin Fetch Metadata', () => {
    expect(
      isSameOriginRequest(post({ host: 'localhost:3000', 'sec-fetch-site': 'same-origin' })),
    ).toBe(true);
    expect(
      isSameOriginRequest(post({ host: 'localhost:3000', 'sec-fetch-site': 'cross-site' })),
    ).toBe(false);
    expect(isSameOriginRequest(post({ host: 'localhost:3000' }))).toBe(false);
  });
});
