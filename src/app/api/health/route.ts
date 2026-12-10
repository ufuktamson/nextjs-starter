// Liveness for Docker and load balancers. It checks only that the server answers; this app has no
// required dependencies. Never cached.
export const dynamic = 'force-dynamic';

export function GET(): Response {
  return Response.json(
    { status: 'ok', uptimeSeconds: Math.round(process.uptime()) },
    { headers: { 'cache-control': 'no-store' } },
  );
}
