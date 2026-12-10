/** Build- and runtime facts that Next.js inlines or sets; safe in the proxy and on the client. */
export const isDevelopment = process.env.NODE_ENV === 'development';
