import { notFound } from 'next/navigation';
import * as rootParams from 'next/root-params';
import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';

import { loadMessages, routing } from '@/core/i18n';

import { messageLoaders } from './features';

// next-intl request configuration (referenced from next.config.ts). The locale comes from the
// `[locale]` root segment, or from an explicit `getTranslations({ locale })` override.
export default getRequestConfig(async ({ locale: explicit }) => {
  const requested = explicit ?? (await rootParams.locale());
  if (!hasLocale(routing.locales, requested)) notFound();
  return {
    locale: requested,
    messages: await loadMessages(requested, messageLoaders),
    timeZone: 'UTC',
  };
});
