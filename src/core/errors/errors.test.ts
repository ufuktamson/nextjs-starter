import { describe, expect, it, vi } from 'vitest';

import { AppError, isAppError, toAppError } from './app-error';
import { appErrorFromProblem, problemResponse } from './problem';

describe('appErrorFromProblem', () => {
  it('keeps the code, detail, request ID and field errors of Problem Details', () => {
    const error = appErrorFromProblem(422, {
      type: 'about:blank',
      title: 'Validation failed',
      detail: 'The request body contains invalid fields.',
      status: 422,
      code: 'VALIDATION_ERROR',
      requestId: 'req-from-body',
      errors: [{ field: 'email', code: 'isEmail', message: 'must be an email' }, 'junk'],
    });
    expect(error).toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 422,
      message: 'The request body contains invalid fields.',
      requestId: 'req-from-body',
    });
    expect(error.fields).toEqual([
      { field: 'email', code: 'isEmail', message: 'must be an email' },
    ]);
  });

  it('falls back to the title, the header request ID and an HTTP code', () => {
    expect(appErrorFromProblem(401, { title: 'Nope' }, 'req-header')).toMatchObject({
      code: 'HTTP_401',
      message: 'Nope',
      requestId: 'req-header',
    });
    expect(appErrorFromProblem(502, '<html>').message).toBe('Request failed with status 502');
  });
});

describe('problemResponse', () => {
  it('returns application/problem+json', async () => {
    const response = problemResponse({ title: 'Forbidden', status: 403, code: 'FORBIDDEN' });
    expect(response.status).toBe(403);
    expect(response.headers.get('content-type')).toBe('application/problem+json');
    expect(await response.json()).toMatchObject({ type: 'about:blank', code: 'FORBIDDEN' });
  });

  it('never exposes internal detail on 5xx responses', async () => {
    const response = problemResponse({
      title: 'Database exploded',
      detail: 'connection string postgres://secret',
      status: 500,
      code: 'DB_DOWN',
      requestId: 'req-1',
    });
    expect(await response.json()).toEqual({
      type: 'about:blank',
      title: 'Internal error',
      status: 500,
      code: 'INTERNAL_ERROR',
      requestId: 'req-1',
    });
  });
});

describe('toAppError', () => {
  it('passes AppErrors through and wraps everything else with a cause', () => {
    const original = new AppError({ code: 'X', status: 400, message: 'x' });
    expect(toAppError(original)).toBe(original);
    const wrapped = toAppError(new RangeError('boom'));
    expect(isAppError(wrapped)).toBe(true);
    expect(wrapped).toMatchObject({ code: 'UNKNOWN', status: 0, message: 'boom' });
    expect(wrapped.cause).toBeInstanceOf(RangeError);
    expect(toAppError('text').message).toBe('Unknown error');
  });
});

describe('isAppError', () => {
  it('recognizes an AppError from another copy of the module (another route bundle)', async () => {
    vi.resetModules();
    const other = await import('./app-error');
    expect(other.AppError).not.toBe(AppError);
    const foreign = new other.AppError({ code: 'ACCESS_TOKEN_INVALID', status: 401, message: 'x' });
    expect(foreign instanceof AppError).toBe(false);
    expect(isAppError(foreign)).toBe(true);
    expect(toAppError(foreign)).toBe(foreign);
  });

  it('rejects look-alikes without the brand', () => {
    expect(isAppError({ name: 'AppError', code: 'X', status: 400 })).toBe(false);
    expect(isAppError(new Error('plain'))).toBe(false);
    expect(isAppError(null)).toBe(false);
  });
});
