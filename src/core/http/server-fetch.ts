import 'server-only';

import { AppError } from '../errors/app-error';
import { appErrorFromProblem } from '../errors/problem';
import { REQUEST_ID_HEADER } from '../logging/request-id';

export interface ServerFetchConfig {
  /** Absolute base URL of the API, for example http://127.0.0.1:4010. */
  baseUrl: string;
  /** Per-request timeout. Default 10 seconds. */
  timeoutMs?: number;
}

export interface ServerRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Serialized as JSON. */
  body?: unknown;
  /** Sent as `Authorization: Bearer <token>`; never logged. */
  accessToken?: string | undefined;
  requestId?: string | null | undefined;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export type ServerFetch = <T>(path: string, request?: ServerRequest) => Promise<T>;

/**
 * Native fetch for server-to-API calls (Server Components, Route Handlers, Server Actions).
 * Responses are never cached by Next.js, because they may be user-specific. Every failure becomes
 * an AppError: Problem Details responses keep their `code`, a missing response is NETWORK_ERROR
 * or TIMEOUT, and a malformed success body is INVALID_RESPONSE. Nothing is retried here.
 */
export function createServerFetch({ baseUrl, timeoutMs = 10_000 }: ServerFetchConfig): ServerFetch {
  return async function serverFetch<T>(path: string, request: ServerRequest = {}): Promise<T> {
    const { method = 'GET', body, accessToken, requestId, headers = {}, signal } = request;
    const url = new URL(path, baseUrl);
    const timeout = AbortSignal.timeout(timeoutMs);
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        cache: 'no-store',
        headers: {
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
          ...(requestId ? { [REQUEST_ID_HEADER]: requestId } : {}),
          ...headers,
        },
        body: body === undefined ? null : JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
    } catch (error) {
      const timedOut = timeout.aborted;
      throw new AppError({
        code: timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
        status: 0,
        message: timedOut
          ? `${method} ${url.pathname} timed out after ${timeoutMs} ms`
          : `${method} ${url.pathname} failed without a response`,
        requestId: requestId ?? undefined,
        cause: error,
      });
    }

    const responseRequestId = response.headers.get(REQUEST_ID_HEADER) ?? requestId;
    if (response.status === 204) return undefined as T;
    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = text === '' ? undefined : JSON.parse(text);
    } catch (error) {
      if (!response.ok) throw appErrorFromProblem(response.status, undefined, responseRequestId);
      throw new AppError({
        code: 'INVALID_RESPONSE',
        status: response.status,
        message: `${method} ${url.pathname} returned a body that is not JSON`,
        requestId: responseRequestId ?? undefined,
        cause: error,
      });
    }
    if (!response.ok) throw appErrorFromProblem(response.status, parsed, responseRequestId);
    return parsed as T;
  };
}
