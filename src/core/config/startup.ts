import 'server-only';

import { ConfigError } from './parse-env';

/**
 * Validates every configuration schema at server startup. On invalid configuration it prints the
 * problems as one JSON line and exits (environment-configuration.md: fail fast).
 */
export function validateServerConfig(
  checks: (() => unknown)[],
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
