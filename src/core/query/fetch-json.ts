import { AppError } from '../errors/app-error';
import { appErrorFromProblem } from '../errors/problem';

/**
 * Browser fetch for this app's own Route Handlers (same origin, cookies included). Failures
 * become AppError, like server-side calls, so components handle one error type.
 */
export async function fetchJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('accept')) headers.set('accept', 'application/json');
  let response: Response;
  try {
    response = await fetch(path, { ...init, credentials: 'same-origin', headers });
  } catch (error) {
    throw new AppError({
      code: 'NETWORK_ERROR',
      status: 0,
      message: `${path} failed without a response`,
      cause: error,
    });
  }
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    throw appErrorFromProblem(response.status, body, response.headers.get('x-request-id'));
  }
  return body as T;
}
