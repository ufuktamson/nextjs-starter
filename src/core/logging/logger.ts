import 'server-only';

import { isSpanContextValid, trace } from '@opentelemetry/api'; // @module telemetry
import { headers } from 'next/headers';

import { getServerEnv, type LogLevel } from '../config/env.server';
import { redact } from './redact';
import { REQUEST_ID_HEADER } from './request-id';

const SEVERITY: Record<LogLevel, number> = {
  trace: 10,
  debug: 20,
  info: 30,
  warn: 40,
  error: 50,
  fatal: 60,
};

export type LogFields = Record<string, unknown>;
type LogMethod = (message: string, fields?: LogFields) => void;

export interface Logger {
  fatal: LogMethod;
  error: LogMethod;
  warn: LogMethod;
  info: LogMethod;
  debug: LogMethod;
  trace: LogMethod;
  /** A logger whose lines always carry these fields (for example requestId, userId). */
  child: (bindings: LogFields) => Logger;
}

interface LoggerOptions {
  level: LogLevel;
  bindings?: LogFields;
  write?: (line: string) => void;
  now?: () => Date;
}

/** Fields from the active trace, when the optional telemetry module is installed. */
function traceFields(): LogFields {
  // @module telemetry:start
  const context = trace.getActiveSpan()?.spanContext();
  if (context && isSpanContextValid(context)) {
    return { traceId: context.traceId, spanId: context.spanId };
  }
  // @module telemetry:end
  return {};
}

/** One JSON line per event on stdout, with central redaction (logging-and-error-handling.md). */
export function createLogger({
  level,
  bindings = {},
  write = (line) => {
    console.log(line);
  },
  now = () => new Date(),
}: LoggerOptions): Logger {
  const threshold = SEVERITY[level];
  const emit =
    (eventLevel: LogLevel): LogMethod =>
    (message, fields = {}) => {
      if (SEVERITY[eventLevel] < threshold) return;
      const line = redact({
        level: eventLevel,
        time: now().toISOString(),
        msg: message,
        ...traceFields(),
        ...bindings,
        ...fields,
      });
      write(JSON.stringify(line));
    };
  return {
    fatal: emit('fatal'),
    error: emit('error'),
    warn: emit('warn'),
    info: emit('info'),
    debug: emit('debug'),
    trace: emit('trace'),
    child: (extra) => createLogger({ level, bindings: { ...bindings, ...extra }, write, now }),
  };
}

let rootLogger: Logger | undefined;

/** The process-wide logger at LOG_LEVEL. */
export function getLogger(): Logger {
  rootLogger ??= createLogger({ level: getServerEnv().LOG_LEVEL });
  return rootLogger;
}

/** A logger bound to the current request's ID (set by src/proxy.ts). Request scope only. */
export async function getRequestLogger(): Promise<Logger> {
  const requestId = (await headers()).get(REQUEST_ID_HEADER);
  return requestId ? getLogger().child({ requestId }) : getLogger();
}
