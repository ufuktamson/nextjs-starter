/** Keys whose values never reach a log line (logging-and-error-handling.md, "Redaction"). */
const REDACTED_KEYS = [
  'authorization',
  'cookie',
  'set-cookie',
  'password',
  'refreshtoken',
  'accesstoken',
  'token',
  'secret',
];

export const REDACTED = '[REDACTED]';

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[_-]/g, '');
  return REDACTED_KEYS.some((entry) => normalized === entry.replace(/[_-]/g, ''));
}

/** Returns a copy with sensitive values replaced, recursing into objects, arrays and errors. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[Truncated]';
  if (value instanceof Error) {
    const error = value as Error & { code?: unknown; status?: unknown };
    return redact(
      {
        name: error.name,
        message: error.message,
        ...(error.code === undefined ? {} : { code: error.code }),
        ...(error.status === undefined ? {} : { status: error.status }),
        stack: error.stack,
        ...(error.cause === undefined ? {} : { cause: error.cause }),
      },
      depth + 1,
    );
  }
  if (Array.isArray(value)) return value.map((entry) => redact(entry, depth + 1));
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        isSensitiveKey(key) ? REDACTED : redact(entry, depth + 1),
      ]),
    );
  }
  return value;
}
