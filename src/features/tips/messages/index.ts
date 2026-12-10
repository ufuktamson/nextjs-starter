import type { MessageLoader, Messages } from '@/core/i18n';

export const loadTipsMessages: MessageLoader = async (locale) =>
  ((await import(`./${locale}.json`)) as { default: Messages }).default;
