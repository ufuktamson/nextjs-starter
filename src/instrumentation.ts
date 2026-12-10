import type { Instrumentation } from 'next';

// Next.js also compiles this file for the Edge runtime. The literal NEXT_RUNTIME checks let the
// bundler drop the Node.js-only code there; this app runs on the Node.js runtime only.

/** Runs once when a server instance starts: configuration checks and optional modules. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { registerNode } = await import('./instrumentation-node');
    registerNode();
  }
}

/** The server-side error boundary: one structured log line per unhandled request error. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    (await import('./instrumentation-node')).logRequestError(error, request, context);
  }
};
