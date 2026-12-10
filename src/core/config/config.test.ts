import { describe, expect, it, vi } from 'vitest';

import { readClientEnv } from './env.client';
import { readServerEnv } from './env.server';
import { isPlaceholderUrl } from './site';

/** The template's siteUrl; tests pass it explicitly so they do not depend on site.identity.json. */
const PLACEHOLDER = 'https://example.com';
import { ConfigError, isHttpUrl, lazyConfig } from './parse-env';
import { validateServerConfig } from './startup';

describe('server environment', () => {
  it('uses development defaults', () => {
    expect(readServerEnv({})).toEqual({
      NODE_ENV: 'development',
      LOG_LEVEL: 'info',
      SITE_URL: 'http://localhost:3000',
    });
  });

  it('treats empty values as unset', () => {
    expect(readServerEnv({ LOG_LEVEL: '', SITE_URL: '' }).LOG_LEVEL).toBe('info');
  });

  it('requires SITE_URL in production instead of using the development default', () => {
    expect(() => readServerEnv({ NODE_ENV: 'production' }, PLACEHOLDER)).toThrow(
      'SITE_URL is required in production',
    );
    expect(
      readServerEnv({ NODE_ENV: 'production', SITE_URL: 'https://app.example.com' }).SITE_URL,
    ).toBe('https://app.example.com');
  });

  it('defaults SITE_URL in production to a real identity siteUrl, never to a placeholder', () => {
    expect(readServerEnv({ NODE_ENV: 'production' }, 'https://acme.dev').SITE_URL).toBe(
      'https://acme.dev',
    );
    expect(
      readServerEnv(
        { NODE_ENV: 'production', SITE_URL: 'https://www.acme.dev' },
        'https://acme.dev',
      ).SITE_URL,
    ).toBe('https://www.acme.dev');
    for (const placeholder of [
      'https://example.com',
      'https://shop.example.org',
      'https://a.test',
    ]) {
      expect(() => readServerEnv({ NODE_ENV: 'production' }, placeholder)).toThrow(
        'SITE_URL is required in production',
      );
    }
  });

  it('recognizes reserved example and test domains as placeholders', () => {
    expect(isPlaceholderUrl('https://example.com')).toBe(true);
    expect(isPlaceholderUrl('http://localhost:3000')).toBe(true);
    expect(isPlaceholderUrl('https://app.invalid')).toBe(true);
    expect(isPlaceholderUrl('not a url')).toBe(true);
    expect(isPlaceholderUrl('https://acme.dev')).toBe(false);
    expect(isPlaceholderUrl('https://notexample.com')).toBe(false);
  });

  it('reports every invalid value at once', () => {
    const error = (() => {
      try {
        readServerEnv({ LOG_LEVEL: 'verbose', SITE_URL: 'ftp://files' });
      } catch (caught) {
        return caught;
      }
      return undefined;
    })();
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).problems).toHaveLength(2);
  });
});

describe('public environment', () => {
  it('derives the app environment from NODE_ENV when unset', () => {
    expect(readClientEnv({ NODE_ENV: 'production' }).NEXT_PUBLIC_APP_ENV).toBe('production');
    expect(readClientEnv({ NODE_ENV: 'development' }).NEXT_PUBLIC_APP_ENV).toBe('development');
  });

  it('accepts preview and rejects unknown values', () => {
    expect(readClientEnv({ NEXT_PUBLIC_APP_ENV: 'preview' }).NEXT_PUBLIC_APP_ENV).toBe('preview');
    expect(() => readClientEnv({ NEXT_PUBLIC_APP_ENV: 'staging' })).toThrow(ConfigError);
  });
});

describe('helpers', () => {
  it('accepts only absolute http(s) URLs, including localhost', () => {
    expect(isHttpUrl('http://localhost:3000')).toBe(true);
    expect(isHttpUrl('https://example.com/path')).toBe(true);
    expect(isHttpUrl('mailto:a@example.com')).toBe(false);
    expect(isHttpUrl('/relative')).toBe(false);
    expect(isHttpUrl(undefined)).toBe(true);
  });

  it('parses lazily and once', () => {
    const parse = vi.fn(() => ({ value: 1 }));
    const get = lazyConfig(parse);
    expect(parse).not.toHaveBeenCalled();
    expect(get()).toBe(get());
    expect(parse).toHaveBeenCalledTimes(1);
  });
});

describe('startup validation', () => {
  it('exits with status 1 and one fatal JSON line on invalid configuration', () => {
    const print = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const exit = vi.fn<(code: number) => never>();
    validateServerConfig([() => readServerEnv({ NODE_ENV: 'production' }, PLACEHOLDER)], exit);
    expect(exit).toHaveBeenCalledWith(1);
    const line = JSON.parse(String(print.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(line).toMatchObject({
      level: 'fatal',
      problems: ['SITE_URL is required in production'],
    });
  });

  it('does nothing when every check passes, and rethrows unexpected errors', () => {
    const exit = vi.fn<(code: number) => never>();
    validateServerConfig([() => readServerEnv({})], exit);
    expect(exit).not.toHaveBeenCalled();
    expect(() => {
      validateServerConfig(
        [
          () => {
            throw new TypeError('bug');
          },
        ],
        exit,
      );
    }).toThrow('bug');
  });
});
