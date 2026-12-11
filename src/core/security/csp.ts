export interface CspOptions {
  nonce: string;
  /** `next dev` needs eval for React debugging and Fast Refresh. Never true in production. */
  development: boolean;
}

/**
 * Content-Security-Policy with a per-request nonce (security.md#web). `strict-dynamic` lets the
 * nonced Next.js bootstrap load its chunks. Inline style attributes are allowed because React
 * renders `style` props (for example progress bars) as attributes; inline style elements are not.
 */
export function buildContentSecurityPolicy({ nonce, development }: CspOptions): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(development ? ["'unsafe-eval'"] : []),
    ],
    // A nonce would make browsers ignore unsafe-inline and block the dev overlay's styles.
    'style-src': development ? ["'self'", "'unsafe-inline'"] : ["'self'", `'nonce-${nonce}'`],
    'style-src-attr': ["'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'font-src': ["'self'"],
    'connect-src': ["'self'", ...(development ? ['ws:'] : [])],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

/** A 128-bit random nonce, base64 encoded. */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}
