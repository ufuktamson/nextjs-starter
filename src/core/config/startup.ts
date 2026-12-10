import 'server-only';

import { getServerEnv } from './env.server';
import { ConfigError } from './parse-env';

/** Optional modules register their configuration checks on tagged lines. */
const checks: (() => unknown)[] = [getServerEnv];

/**
 * Validates every configuration schema at server startup. On invalid configuration it prints the
 * problems as one JSON line and exits (environment-configuration.md: fail fast).
 */
export function validateServerConfig(
  exit: (code: number) => never = (code) => process.exit(code),
): void {
  try {
    for (const check of checks) check();
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.error(JSON.stringify({ level: 'fatal', msg: error.message, problems: error.problems }));
    exit(1);
  }
}
