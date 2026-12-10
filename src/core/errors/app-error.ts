/** Stable machine-readable codes produced by the client side of the app. API codes pass through. */
export type ClientErrorCode = 'NETWORK_ERROR' | 'TIMEOUT' | 'INVALID_RESPONSE' | 'UNKNOWN';

export interface FieldError {
  field: string;
  code: string;
  message: string;
}

export interface AppErrorInit {
  code: string;
  status: number;
  message: string;
  requestId?: string | undefined;
  fields?: FieldError[] | undefined;
  cause?: unknown;
}

/**
 * The single error type features handle (logging-and-error-handling.md). `status` is 0 when no
 * HTTP response was received.
 */
export class AppError extends Error {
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
  return error instanceof AppError;
}

/** Wraps anything thrown into an AppError, keeping the original as `cause`. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  return new AppError({
    code: 'UNKNOWN',
    status: 0,
    message: error instanceof Error ? error.message : 'Unknown error',
    cause: error,
  });
}
