import { trace } from '@opentelemetry/api';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { startServer } from '@/test/servers';

import { createLogger } from '../logging/logger';
import { readTelemetryConfig } from './config';
import { registerTelemetry } from './register';

vi.mock('next/headers', () => ({ headers: () => Promise.resolve(new Headers()) }));

let receiver: Awaited<ReturnType<typeof startServer>> | undefined;
afterEach(async () => {
  trace.disable();
  await receiver?.close();
  receiver = undefined;
});

describe('telemetry configuration', () => {
  it('is off without an endpoint and validates the endpoint when set', () => {
    expect(readTelemetryConfig({})).toEqual({ endpoint: undefined, serviceName: 'nextjs-starter' });
    expect(() => readTelemetryConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: 'collector:4318' })).toThrow(
      'absolute http(s) URL',
    );
  });

  it('starts nothing when no endpoint is configured', () => {
    expect(registerTelemetry({ endpoint: undefined, serviceName: 'x' })).toBeNull();
    expect(trace.getActiveSpan()).toBeUndefined();
  });
});

describe('registerTelemetry', () => {
  it('exports spans over OTLP/HTTP and puts trace IDs on log lines', async () => {
    const requests: { url: string | undefined; type: string | undefined; body: string }[] = [];
    receiver = await startServer((req, res) => {
      requests.push({ url: req.url, type: req.headers['content-type'], body: req.body });
      res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    });
    const sdk = registerTelemetry({ endpoint: receiver.url, serviceName: 'starter-test' });
    expect(sdk).not.toBeNull();

    const lines: Record<string, unknown>[] = [];
    const logger = createLogger({
      level: 'info',
      write: (line) => lines.push(JSON.parse(line) as Record<string, unknown>),
    });
    const traceId = trace.getTracer('test').startActiveSpan('checkout', (span) => {
      logger.info('inside span');
      span.end();
      return span.spanContext().traceId;
    });
    await sdk?.shutdown();

    expect(lines[0]).toMatchObject({ traceId, spanId: expect.any(String) as string });
    const exported = requests.find((entry) => entry.url === '/v1/traces');
    expect(exported?.type).toContain('application/json');
    expect(exported?.body).toContain('checkout');
    expect(exported?.body).toContain('starter-test');
    expect(exported?.body).toContain(traceId);
  });
});
