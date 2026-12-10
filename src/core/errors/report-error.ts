/**
 * The single hook point for reporting errors caught by client error boundaries
 * (logging-and-error-handling.md). It logs to the browser console by default; connect an error
 * reporting service here. Server errors are logged by `onRequestError` in src/instrumentation.ts.
 */
export function reportError(error: Error & { digest?: string }, context: Record<string, unknown>) {
  // eslint-disable-next-line no-console -- local default of the reporting hook
  console.error('[app] unhandled error', {
    name: error.name,
    message: error.message,
    digest: error.digest,
    ...context,
  });
}
