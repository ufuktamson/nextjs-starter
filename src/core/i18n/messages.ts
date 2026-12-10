import type { Locale } from './locales';

export type Messages = Record<string, unknown>;
export type MessageLoader = (locale: Locale) => Promise<Messages>;

/** Merges message namespaces from core and features. A duplicated namespace is a bug. */
export async function loadMessages(locale: Locale, loaders: MessageLoader[]): Promise<Messages> {
  const parts = await Promise.all(loaders.map((load) => load(locale)));
  const merged: Messages = {};
  for (const part of parts) {
    for (const [namespace, value] of Object.entries(part)) {
      if (namespace in merged) throw new Error(`Duplicate message namespace "${namespace}"`);
      merged[namespace] = value;
    }
  }
  return merged;
}

/** Core namespaces (messages/<locale>.json). */
export const loadCoreMessages: MessageLoader = async (locale) =>
  ((await import(`../../../messages/${locale}.json`)) as { default: Messages }).default;
