import { handleRefreshRequest } from '@/features/auth/server';

export const dynamic = 'force-dynamic';

export function GET(request: Request): Promise<Response> {
  return handleRefreshRequest(request);
}
