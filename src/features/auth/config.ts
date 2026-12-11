import 'server-only';

import { boolean, object, string } from 'yup';

import { isHttpUrl, lazyConfig, parseEnv } from '@/core/config/parse-env';

const MIN_SECRET_BYTES = 32;

function isSessionSecret(value: string | undefined): boolean {
  if (value === undefined) return true;
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return false;
  const bytes = Buffer.from(value, 'base64url');
  return bytes.length >= MIN_SECRET_BYTES && bytes.toString('base64url') === value;
}

const authEnvSchema = object({
  NODE_ENV: string().default('development'),
  AUTH_API_URL: string()
    .test('absolute-url', 'AUTH_API_URL must be an absolute http(s) URL', isHttpUrl)
    .when('NODE_ENV', {
      is: 'production',
      then: (schema) => schema.required('AUTH_API_URL is required in production'),
      otherwise: (schema) => schema.default('http://127.0.0.1:4010'),
    }),
  AUTH_FORWARD_CLIENT_ADDRESS: boolean().default(false),
  SESSION_SECRET: string()
    .test(
      'secret-length',
      `SESSION_SECRET must be base64url and decode to at least ${MIN_SECRET_BYTES} bytes`,
      isSessionSecret,
    )
    .when('NODE_ENV', {
      is: 'production',
      then: (schema) => schema.required('SESSION_SECRET is required in production'),
    }),
});

const EPHEMERAL_SECRET = Symbol.for('tamson.auth.ephemeralSessionSecret');

/** One random key per server process, shared by every route bundle that loads this module. */
function processSecret(): Buffer {
  const store = globalThis as typeof globalThis & { [EPHEMERAL_SECRET]?: Buffer };
  store[EPHEMERAL_SECRET] ??= crypto.getRandomValues(Buffer.alloc(MIN_SECRET_BYTES));
  return store[EPHEMERAL_SECRET];
}

export interface AuthConfig {
  apiUrl: string;
  /** Key material for the session cookie. */
  sessionSecret: Buffer;
  /** True when no SESSION_SECRET was configured (development and test only). */
  ephemeralSecret: boolean;
  /**
   * Forward the incoming X-Forwarded-For to the API, so that its per-client rate limits see the
   * visitor instead of this server. Only behind a reverse proxy that sets the header.
   */
  forwardClientAddress: boolean;
}

export function readAuthConfig(source: Record<string, string | undefined>): AuthConfig {
  const env = parseEnv('auth', authEnvSchema, source);
  return {
    apiUrl: String(env.AUTH_API_URL),
    // Outside production a missing secret gets a random per-process key: sessions end when the
    // server restarts, and no shared default secret exists anywhere.
    sessionSecret: env.SESSION_SECRET
      ? Buffer.from(env.SESSION_SECRET, 'base64url')
      : processSecret(),
    ephemeralSecret: env.SESSION_SECRET === undefined,
    forwardClientAddress: env.AUTH_FORWARD_CLIENT_ADDRESS,
  };
}

export const getAuthConfig = lazyConfig(() =>
  readAuthConfig({
    NODE_ENV: process.env.NODE_ENV,
    AUTH_API_URL: process.env.AUTH_API_URL,
    AUTH_FORWARD_CLIENT_ADDRESS: process.env.AUTH_FORWARD_CLIENT_ADDRESS,
    SESSION_SECRET: process.env.SESSION_SECRET,
  }),
);
