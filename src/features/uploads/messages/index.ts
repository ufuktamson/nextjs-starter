import type { MessageLoader, Messages } from '@/core/i18n';

export const loadUploadsMessages: MessageLoader = async (locale) =>
  ((await import(`./${locale}.json`)) as { default: Messages }).default;
