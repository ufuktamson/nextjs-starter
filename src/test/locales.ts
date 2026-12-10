import { locales, type Locale } from '@/core/i18n/locales';

/**
 * The last enabled locale: Turkish in the starter, English when it is the only one. Tests use it
 * so that localized paths are still checked after `npm run init` removes Turkish.
 */
export const testLocale: Locale = locales[locales.length - 1] ?? 'en';
