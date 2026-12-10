import 'server-only';

import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { NodeSDK } from '@opentelemetry/sdk-node';

import { getTelemetryConfig, type TelemetryConfig } from './config';

/**
 * Starts OpenTelemetry tracing with an OTLP/HTTP exporter (logging-and-error-handling.md,
 * "Observability"). Next.js creates spans for requests, rendering and fetch once a tracer
 * provider is registered. Inert, with nothing started, when no endpoint is configured. No vendor
 * SDK: any OTLP collector works.
 */
export function registerTelemetry(config: TelemetryConfig = getTelemetryConfig()): NodeSDK | null {
  if (!config.endpoint) return null;
  const sdk = new NodeSDK({
    serviceName: config.serviceName,
    traceExporter: new OTLPTraceExporter({
      url: new URL('/v1/traces', config.endpoint).toString(),
    }),
  });
  sdk.start();
  return sdk;
}
