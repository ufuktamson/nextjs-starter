export interface FieldError {
  field: string;
  code: string;
  message: string;
}

export interface AppErrorInit {
  /** Stable machine-readable code: an API code, or NETWORK_ERROR, TIMEOUT, INVALID_RESPONSE, UNKNOWN. */
  code: string;
  status: number;
  message: string;
  requestId?: string | undefined;
  fields?: FieldError[] | undefined;
  cause?: unknown;
}

/**
 * Next.js bundles server code per route, so one process can hold several copies of this class
 * (for example when a process-wide API client created by one route throws in another). The
 * registered symbol identifies an AppError from any copy; `instanceof` would not.
 */
const APP_ERROR_BRAND = Symbol.for('tamson.app-error');

/**
 * The single error type features handle (logging-and-error-handling.md). `status` is 0 when no
 * HTTP response was received.
 */
export class AppError extends Error {
  readonly [APP_ERROR_BRAND] = true;
  readonly code: string;
  readonly status: number;
  readonly requestId: string | undefined;
  readonly fields: FieldError[];

  constructor({ code, status, message, requestId, fields, cause }: AppErrorInit) {
    super(message, { cause });
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.requestId = requestId;
    this.fields = fields ?? [];
  }
}

export function isAppError(error: unknown): error is AppError {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as Partial<Record<symbol, unknown>>)[APP_ERROR_BRAND] === true
  );
}

/** Wraps anything thrown into an AppError, keeping the original as `cause`. */
export function toAppError(error: unknown): AppError {
  if (isAppError(error)) return error;
  return new AppError({
    code: 'UNKNOWN',
    status: 0,
    message: error instanceof Error ? error.message : 'Unknown error',
    cause: error,
  });
}
