import { defaultLocale, locales, type Locale } from '@/core/i18n/locales';

const BASE = 'http://return-to.invalid';

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) < 0x20 || value.charCodeAt(index) === 0x7f) return true;
  }
  return false;
}

/**
 * Accepts only a same-origin relative path (security.md#web: no open redirects). Anything else,
 * including protocol-relative URLs, backslash tricks and API routes, becomes `/`.
 */
export function safeReturnTo(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
  if (value.includes('\\') || hasControlCharacter(value)) return '/';
  try {
    const url = new URL(value, BASE);
    if (url.origin !== BASE || url.pathname.startsWith('//') || /^\/api(?:\/|$)/.test(url.pathname))
      return '/';
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return '/';
  }
}

/** The locale encoded in an external path (`/tr/...`), or the default locale. */
export function localeOfPath(path: string): Locale {
  const segment = path.split('/')[1];
  return locales.find((locale) => locale === segment) ?? defaultLocale;
}
