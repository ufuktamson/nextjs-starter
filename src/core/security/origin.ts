/**
 * The configured public origin is authoritative. Forwarded headers are received from the
 * network and cannot establish an allowed origin.
 */
export function isSameOriginRequest(request: Request, siteUrl: string): boolean {
  const origin = request.headers.get('origin');
  if (origin === null) return request.headers.get('sec-fetch-site') === 'same-origin';
  return origin === new URL(siteUrl).origin;
}
