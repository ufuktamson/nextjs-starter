import { defaultLocale, type Locale } from '@/core/i18n/locales';

/**
 * The external path of `path` in `locale` (English unprefixed, others under /<locale>). Pure, so
 * Route Handlers and Server Actions can use it without the next-intl request configuration.
 */
export function localizedPath(locale: Locale, path: string): string {
  // Widened to string so that this stays valid when English is the only enabled locale.
  const segment: string = locale;
  if (segment === defaultLocale) return path;
  return path === '/' ? `/${segment}` : `/${segment}${path}`;
}

const REFRESH_ROUTE = '/api/auth/refresh';

/** The refresh Route Handler URL that returns to `returnTo` afterwards. */
export function refreshPath(returnTo: string, attempt: 0 | 1 | 2 = 0): string {
  const query = new URLSearchParams({ returnTo });
  if (attempt > 0) query.set('retried', String(attempt));
  return `${REFRESH_ROUTE}?${query.toString()}`;
}

/** The localized sign-in page, remembering where to go afterwards. */
export function signInPath(locale: Locale, returnTo: string, reason?: 'unavailable'): string {
  const query = new URLSearchParams(returnTo === '/' ? {} : { returnTo });
  if (reason) query.set('reason', reason);
  const search = query.toString();
  return `${localizedPath(locale, '/sign-in')}${search ? `?${search}` : ''}`;
}
