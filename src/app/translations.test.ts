import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { defaultLocale, locales } from '@/core/i18n';

const root = path.resolve(import.meta.dirname, '../..');

/** Every directory holding `<locale>.json` message files: messages/ and each feature's. */
function messageDirectories(): string[] {
  const features = path.join(root, 'src/features');
  return [
    path.join(root, 'messages'),
    ...readdirSync(features)
      .map((name) => path.join(features, name, 'messages'))
      .filter((dir) => {
        try {
          return readdirSync(dir).some((file) => file.endsWith('.json'));
        } catch {
          return false;
        }
      }),
  ];
}

function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keys(child, prefix ? `${prefix}.${key}` : key),
  );
}

const read = (dir: string, locale: string) =>
  JSON.parse(readFileSync(path.join(dir, `${locale}.json`), 'utf8')) as unknown;

describe('translations', () => {
  it.each(messageDirectories().map((dir) => [path.relative(root, dir), dir]))(
    '%s has the same keys in every enabled locale',
    (_name, dir) => {
      const reference = keys(read(dir, defaultLocale)).sort();
      for (const locale of locales) expect(keys(read(dir, locale)).sort()).toEqual(reference);
      const files = readdirSync(dir).filter((file) => file.endsWith('.json'));
      expect(files.sort()).toEqual(locales.map((locale) => `${locale}.json`).sort());
    },
  );

  it('has no empty strings', () => {
    for (const dir of messageDirectories()) {
      for (const locale of locales) {
        expect(JSON.stringify(read(dir, locale))).not.toContain('""');
      }
    }
  });
});
