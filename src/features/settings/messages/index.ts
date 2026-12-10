import type { MessageLoader, Messages } from '@/core/i18n';

export const loadSettingsMessages: MessageLoader = async (locale) =>
  ((await import(`./${locale}.json`)) as { default: Messages }).default;
