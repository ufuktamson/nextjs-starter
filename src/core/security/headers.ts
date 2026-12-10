/**
 * Static security headers for every response (security.md#web). The nonce-based CSP is added
 * per request in src/proxy.ts. HSTS is ignored by browsers on plain-HTTP localhost.
 */
export const securityHeaders: { key: string; value: string }[] = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value:
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=(), interest-cohort=()',
  },
  { key: 'X-Frame-Options', value: 'DENY' },
];
