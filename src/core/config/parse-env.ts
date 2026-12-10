import { ValidationError, type InferType, type ObjectSchema, type AnyObject } from 'yup';

/** Thrown when environment variables do not match their schema. Lists every problem at once. */
export class ConfigError extends Error {
  readonly problems: string[];

  constructor(scope: string, problems: string[]) {
    super(`Invalid ${scope} configuration:\n  - ${problems.join('\n  - ')}`);
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

/**
 * Validates raw environment values with a Yup schema. Empty strings count as unset, so that
 * `NAME=` in a .env file falls back to the schema default instead of failing as an empty value.
 */
export function parseEnv<TSchema extends ObjectSchema<AnyObject>>(
  scope: string,
  schema: TSchema,
  values: Record<string, string | undefined>,
): InferType<TSchema> {
  const input = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, value === '' ? undefined : value]),
  );
  try {
    return schema.validateSync(input, {
      abortEarly: false,
      stripUnknown: true,
    });
  } catch (error) {
    if (error instanceof ValidationError) throw new ConfigError(scope, error.errors);
    throw error;
  }
}

/** Memoizes a parser so configuration is validated once, on first use at runtime. */
export function lazyConfig<T>(parse: () => T): () => T {
  let value: { current: T } | undefined;
  return () => {
    value ??= { current: parse() };
    return value.current;
  };
}

/** Accepts absolute http and https URLs, including localhost (Yup's `url()` rejects it). */
export function isHttpUrl(value: string | undefined): boolean {
  if (value === undefined) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}
