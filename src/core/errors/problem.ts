import { AppError, type FieldError } from './app-error';

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

/** RFC 9457 Problem Details as the API and this app's Route Handlers emit them. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  instance?: string;
  requestId?: string;
  errors?: FieldError[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function parseFieldErrors(value: unknown): FieldError[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((entry) => ({
    field: typeof entry.field === 'string' ? entry.field : '',
    code: typeof entry.code === 'string' ? entry.code : 'invalid',
    message: typeof entry.message === 'string' ? entry.message : '',
  }));
}

/** Builds an AppError from an HTTP status and a (possibly non-conforming) response body. */
export function appErrorFromProblem(
  status: number,
  body: unknown,
  requestId?: string | null,
): AppError {
  const problem = isRecord(body) ? body : {};
  const code = typeof problem.code === 'string' ? problem.code : `HTTP_${status}`;
  const message =
    typeof problem.detail === 'string'
      ? problem.detail
      : typeof problem.title === 'string'
        ? problem.title
        : `Request failed with status ${status}`;
  return new AppError({
    code,
    status,
    message,
    requestId: typeof problem.requestId === 'string' ? problem.requestId : (requestId ?? undefined),
    fields: parseFieldErrors(problem.errors),
  });
}

/** A Problem Details response for Route Handlers. 5xx responses never include internal detail. */
export function problemResponse(
  problem: Omit<ProblemDetails, 'type'> & { type?: string },
  init: { headers?: Record<string, string> } = {},
): Response {
  const body: ProblemDetails =
    problem.status >= 500
      ? {
          type: 'about:blank',
          title: 'Internal error',
          status: problem.status,
          code: 'INTERNAL_ERROR',
          ...(problem.requestId ? { requestId: problem.requestId } : {}),
        }
      : { type: 'about:blank', ...problem };
  return new Response(JSON.stringify(body), {
    status: problem.status,
    headers: { 'content-type': PROBLEM_CONTENT_TYPE, ...init.headers },
  });
}
