/** Enabled locales. English is the default and has no URL prefix; others use /<locale>. */
export const locales = [
  'en',
  'tr', // @locale tr
] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

/** Each language's name in that language, for the language switcher. */
export const localeNames: Record<Locale, string> = {
  en: 'English',
  tr: 'Türkçe', // @locale tr
};
