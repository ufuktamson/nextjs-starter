import type { Instrumentation } from 'next';

import { getServerEnv } from '@/core/config/env.server';
import { validateServerConfig } from '@/core/config/startup';
import { getLogger } from '@/core/logging/logger';
import { getTelemetryConfig } from '@/core/telemetry/config'; // @module telemetry
import { registerTelemetry } from '@/core/telemetry/register'; // @module telemetry
import { getAuthConfig } from '@/features/auth/config'; // @module auth

/**
 * Validates every configuration schema (core and modules) so that a misconfigured deployment
 * stops at startup instead of failing on the first request, then starts optional services.
 */
export function registerNode(): void {
  const checks: (() => unknown)[] = [getServerEnv];
  checks.push(getAuthConfig); // @module auth
  checks.push(getTelemetryConfig); // @module telemetry
  validateServerConfig(checks);
  registerTelemetry(); // @module telemetry
}

type RequestErrorArgs = Parameters<Instrumentation.onRequestError>;

export function logRequestError(...[error, request, context]: RequestErrorArgs): void {
  const requestId = request.headers['x-request-id'];
  getLogger().error('unhandled request error', {
    requestId: typeof requestId === 'string' ? requestId : undefined,
    method: request.method,
    path: request.path.split('?')[0],
    routePath: context.routePath,
    routeType: context.routeType,
    error,
  });
}
