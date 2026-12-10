import 'server-only';

import { object, string } from 'yup';

import { isHttpUrl, lazyConfig, parseEnv } from './parse-env';
import { isPlaceholderUrl, site } from './site';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/** In production SITE_URL defaults to the identity's siteUrl, unless that is a placeholder. */
const serverEnvSchema = (identitySiteUrl: string) =>
  object({
    NODE_ENV: string().oneOf(['development', 'production', 'test']).default('development'),
    LOG_LEVEL: string().oneOf(LOG_LEVELS).default('info'),
    SITE_URL: string()
      .test('absolute-url', 'SITE_URL must be an absolute http(s) URL', isHttpUrl)
      .when('NODE_ENV', {
        is: 'production',
        then: (schema) =>
          isPlaceholderUrl(identitySiteUrl)
            ? schema.required('SITE_URL is required in production')
            : schema.default(identitySiteUrl),
        otherwise: (schema) => schema.default('http://localhost:3000'),
      }),
  });

export interface ServerEnv {
  NODE_ENV: 'development' | 'production' | 'test';
  LOG_LEVEL: LogLevel;
  SITE_URL: string;
}

/** Reads server-only variables from the process environment and validates them. */
export function readServerEnv(
  source: Record<string, string | undefined>,
  identitySiteUrl: string = site.siteUrl,
): ServerEnv {
  return parseEnv('server', serverEnvSchema(identitySiteUrl), source) as ServerEnv;
}

/**
 * Validated server configuration. Parsed on first use at runtime (not during `next build`, which
 * has no deployment variables). instrumentation.ts calls it at startup so that a misconfigured
 * server fails fast.
 */
export const getServerEnv = lazyConfig(() =>
  readServerEnv({
    NODE_ENV: process.env.NODE_ENV,
    LOG_LEVEL: process.env.LOG_LEVEL,
    SITE_URL: process.env.SITE_URL,
  }),
);
