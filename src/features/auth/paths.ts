import type { Locale } from '@/core/i18n/locales';
import { localizedPath } from '@/core/i18n/paths';

export const REFRESH_ROUTE = '/api/auth/refresh';

/** The refresh Route Handler URL that returns to `returnTo` afterwards. */
export function refreshPath(returnTo: string, retried = false): string {
  const query = new URLSearchParams({ returnTo });
  if (retried) query.set('retried', '1');
  return `${REFRESH_ROUTE}?${query.toString()}`;
}

/** The localized sign-in page, remembering where to go afterwards. */
export function signInPath(locale: Locale, returnTo: string, reason?: 'unavailable'): string {
  const query = new URLSearchParams(returnTo === '/' ? {} : { returnTo });
  if (reason) query.set('reason', reason);
  const search = query.toString();
  return `${localizedPath(locale, '/sign-in')}${search ? `?${search}` : ''}`;
}
