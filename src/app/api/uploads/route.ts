import { handleUpload } from '@/features/uploads/server';

export const dynamic = 'force-dynamic';

export function POST(request: Request): Promise<Response> {
  return handleUpload(request);
}
