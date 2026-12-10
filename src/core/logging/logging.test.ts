import { describe, expect, it, vi } from 'vitest';

import { createLogger } from './logger';
import { REDACTED, redact } from './redact';
import { resolveRequestId } from './request-id';

vi.mock('next/headers', () => ({ headers: () => Promise.resolve(new Headers()) }));

function capture(level: Parameters<typeof createLogger>[0]['level']) {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger({
    level,
    write: (line) => lines.push(JSON.parse(line) as Record<string, unknown>),
    now: () => new Date('2026-12-10T12:00:00Z'),
  });
  return { logger, lines };
}

describe('logger', () => {
  it('writes one JSON line per event with level, time and message', () => {
    const { logger, lines } = capture('info');
    logger.info('feedback received', { reference: 'abc' });
    expect(lines).toEqual([
      {
        level: 'info',
        time: '2026-12-10T12:00:00.000Z',
        msg: 'feedback received',
        reference: 'abc',
      },
    ]);
  });

  it('drops events below the configured level', () => {
    const { logger, lines } = capture('warn');
    logger.debug('noise');
    logger.info('noise');
    logger.warn('kept');
    logger.fatal('kept too');
    expect(lines.map((line) => line.level)).toEqual(['warn', 'fatal']);
  });

  it('binds fields in child loggers', () => {
    const { logger, lines } = capture('trace');
    logger.child({ requestId: 'req-1' }).child({ userId: 'u-1' }).trace('hello');
    expect(lines[0]).toMatchObject({ requestId: 'req-1', userId: 'u-1', level: 'trace' });
  });

  it('redacts secrets centrally, whatever the call site passes', () => {
    const { logger, lines } = capture('info');
    logger.error('upstream failed', {
      headers: { Authorization: 'Bearer abc', cookie: 'a=b', accept: 'json' },
      body: { password: 'hunter2', refreshToken: 'rt', nested: [{ access_token: 'at' }] },
    });
    expect(JSON.stringify(lines[0])).not.toMatch(/abc|hunter2|"rt"|"at"|a=b/);
    expect(lines[0]).toMatchObject({ headers: { accept: 'json', cookie: REDACTED } });
  });
});

describe('redact', () => {
  it('serializes errors with their cause and redacts inside them', () => {
    const error = Object.assign(new Error('failed', { cause: { token: 'secret-value' } }), {
      code: 'X',
    });
    const result = redact(error) as Record<string, unknown>;
    expect(result).toMatchObject({ name: 'Error', message: 'failed', code: 'X' });
    expect(result.cause).toEqual({ token: REDACTED });
  });

  it('stops at a maximum depth', () => {
    let value: Record<string, unknown> = { leaf: true };
    for (let index = 0; index < 12; index += 1) value = { child: value };
    expect(JSON.stringify(redact(value))).toContain('[Truncated]');
  });
});

describe('resolveRequestId', () => {
  it('keeps a well-formed incoming ID', () => {
    expect(resolveRequestId('01JABCDEF-request.1')).toBe('01JABCDEF-request.1');
  });

  it('replaces missing, short or malicious values', () => {
    for (const value of [null, undefined, 'short', 'a'.repeat(129), 'abc\ninjected-line']) {
      expect(resolveRequestId(value)).toMatch(/^[0-9a-f-]{36}$/);
    }
  });
});
