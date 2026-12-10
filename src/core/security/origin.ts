/**
 * Cross-site request forgery check for state-changing Route Handlers (security.md#web). Server
 * Actions are checked by Next.js itself. The request's Origin must match the host the request was
 * sent to; requests without an Origin are accepted only when Fetch Metadata says same-origin.
 */
export function isSameOriginRequest(request: Request): boolean {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!host) return false;
  const origin = request.headers.get('origin');
  if (origin === null) return request.headers.get('sec-fetch-site') === 'same-origin';
  try {
    return new URL(origin).host === host.split(',')[0]?.trim();
  } catch {
    return false;
  }
}
