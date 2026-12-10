import { describe, expect, it } from 'vitest';

import { defaultLocale, localeNames, locales } from './locales';
import { loadCoreMessages, loadMessages } from './messages';
import { routing } from './routing';

describe('i18n configuration', () => {
  it('routes English without a prefix and names every locale in its own language', () => {
    expect(defaultLocale).toBe('en');
    expect(routing.localePrefix).toBe('as-needed');
    expect(Object.keys(localeNames)).toEqual([...locales]);
  });
});

describe('loadMessages', () => {
  it('merges namespaces from every loader', async () => {
    const messages = await loadMessages('en', [
      loadCoreMessages,
      () => Promise.resolve({ Feature: { title: 'Feature' } }),
    ]);
    expect(messages).toHaveProperty('Layout.home', 'Home');
    expect(messages).toHaveProperty('Feature.title', 'Feature');
  });

  it('rejects a namespace defined twice', async () => {
    await expect(
      loadMessages('en', [loadCoreMessages, () => Promise.resolve({ Layout: {} })]),
    ).rejects.toThrow('Duplicate message namespace "Layout"');
  });
});
