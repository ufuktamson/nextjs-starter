# Telemetry module (optional)

OpenTelemetry tracing for the Node.js server, exported over OTLP/HTTP to a collector you run.

- `src/core/telemetry/register.ts` starts the Node.js SDK from `instrumentation.ts` when
  `OTEL_EXPORTER_OTLP_ENDPOINT` is set; without it nothing starts and nothing is sent.
- Next.js creates spans for requests, rendering and `fetch`; the exporter sends them to
  `<endpoint>/v1/traces`.
- Log lines written inside a span carry `traceId` and `spanId`, so logs and traces correlate.

| Variable                      | Default          |
| ----------------------------- | ---------------- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | unset (off)      |
| `OTEL_SERVICE_NAME`           | `nextjs-starter` |

Try it locally with any OTLP/HTTP receiver, for example an OpenTelemetry Collector on port 4318:
`OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 npm start`.

Tests: configuration rules, and a test that exports a span to a local OTLP HTTP receiver and
checks the trace IDs on log lines.

Removing it deletes `src/core/telemetry`, the three OpenTelemetry packages, the OTLP variables and
the tagged lines in `instrumentation-node.ts` and the logger.
