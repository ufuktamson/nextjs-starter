import { getPathname, type Locale } from '@/core/i18n';

export const REFRESH_ROUTE = '/api/auth/refresh';

/** The refresh Route Handler URL that returns to `returnTo` afterwards. */
export function refreshPath(returnTo: string, retried = false): string {
  const query = new URLSearchParams({ returnTo });
  if (retried) query.set('retried', '1');
  return `${REFRESH_ROUTE}?${query.toString()}`;
}

/** The localized sign-in page, remembering where to go afterwards. */
export function signInPath(locale: Locale, returnTo: string, reason?: 'unavailable'): string {
  const query: Record<string, string> = returnTo === '/' ? {} : { returnTo };
  if (reason) query.reason = reason;
  return getPathname({ href: { pathname: '/sign-in', query }, locale });
}
