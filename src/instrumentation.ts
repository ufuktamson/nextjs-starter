import type { Instrumentation } from 'next';

/**
 * Runs once when a Next.js server instance starts. Validates configuration so that a
 * misconfigured deployment stops at startup instead of answering every request with an error.
 */
export async function register(): Promise<void> {
  const { isNodeRuntime } = await import('@/core/config/runtime');
  if (!isNodeRuntime()) return;
  const { getServerEnv } = await import('@/core/config/env.server');
  const { validateServerConfig } = await import('@/core/config/startup');
  const checks: (() => unknown)[] = [getServerEnv];
  checks.push((await import('@/features/auth/server')).getAuthConfig); // @module auth
  validateServerConfig(checks);
}

/** The server-side error boundary: one structured log line per unhandled request error. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { getLogger } = await import('@/core/logging/logger');
  const requestId = request.headers['x-request-id'];
  getLogger().error('unhandled request error', {
    requestId: typeof requestId === 'string' ? requestId : undefined,
    method: request.method,
    path: request.path.split('?')[0],
    routePath: context.routePath,
    routeType: context.routeType,
    error,
  });
};
