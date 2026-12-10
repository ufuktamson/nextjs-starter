/** Build- and runtime facts that Next.js inlines or sets; safe in the proxy and on the client. */
export const isDevelopment = process.env.NODE_ENV === 'development';

/** True inside the Node.js server runtime (instrumentation also loads for other runtimes). */
export const isNodeRuntime = (): boolean => process.env.NEXT_RUNTIME === 'nodejs';
