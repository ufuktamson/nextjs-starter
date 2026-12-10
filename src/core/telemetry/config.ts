import 'server-only';

import { object, string } from 'yup';

import { isHttpUrl, lazyConfig, parseEnv } from '../config/parse-env';

const telemetrySchema = object({
  OTEL_EXPORTER_OTLP_ENDPOINT: string().test(
    'absolute-url',
    'OTEL_EXPORTER_OTLP_ENDPOINT must be an absolute http(s) URL',
    isHttpUrl,
  ),
  OTEL_SERVICE_NAME: string().default('nextjs-starter'),
});

export interface TelemetryConfig {
  /** OTLP/HTTP base URL, for example http://localhost:4318. Unset: telemetry is off. */
  endpoint: string | undefined;
  serviceName: string;
}

export function readTelemetryConfig(source: Record<string, string | undefined>): TelemetryConfig {
  const env = parseEnv('telemetry', telemetrySchema, source);
  return { endpoint: env.OTEL_EXPORTER_OTLP_ENDPOINT, serviceName: env.OTEL_SERVICE_NAME };
}

export const getTelemetryConfig = lazyConfig(() =>
  readTelemetryConfig({
    OTEL_EXPORTER_OTLP_ENDPOINT: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
    OTEL_SERVICE_NAME: process.env.OTEL_SERVICE_NAME,
  }),
);
