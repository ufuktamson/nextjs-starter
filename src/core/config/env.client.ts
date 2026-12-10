import { object, string } from 'yup';

import { parseEnv } from './parse-env';

export const APP_ENVS = ['development', 'preview', 'production'] as const;
export type AppEnv = (typeof APP_ENVS)[number];

const clientEnvSchema = object({
  NEXT_PUBLIC_APP_ENV: string().oneOf(APP_ENVS).required(),
});

/**
 * Public configuration. Next.js inlines NEXT_PUBLIC_* at build time, only for static member
 * access, so every value here is public and fixed per build. Never put a secret here.
 */
export function readClientEnv(source: Record<string, string | undefined>): {
  NEXT_PUBLIC_APP_ENV: AppEnv;
} {
  const fallback = source.NODE_ENV === 'production' ? 'production' : 'development';
  const parsed = parseEnv('public', clientEnvSchema, {
    NEXT_PUBLIC_APP_ENV: source.NEXT_PUBLIC_APP_ENV ?? fallback,
  });
  return { NEXT_PUBLIC_APP_ENV: parsed.NEXT_PUBLIC_APP_ENV };
}

export const clientEnv = readClientEnv({
  NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
  NODE_ENV: process.env.NODE_ENV,
});
