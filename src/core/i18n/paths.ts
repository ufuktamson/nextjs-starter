import { defaultLocale, type Locale } from './locales';

/**
 * The external path of `path` in `locale` (English unprefixed, others under /<locale>). Pure, so
 * Route Handlers and Server Actions can use it without the next-intl request configuration.
 */
export function localizedPath(locale: Locale, path: string): string {
  if (locale === defaultLocale) return path;
  return path === '/' ? `/${locale}` : `/${locale}${path}`;
}
