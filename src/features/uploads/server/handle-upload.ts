import 'server-only';

import { createHash } from 'node:crypto';

import { getServerEnv } from '@/core/config/env.server';
import { problemResponse } from '@/core/errors/problem';
import { getLogger } from '@/core/logging/logger';
import { REQUEST_ID_HEADER } from '@/core/logging/request-id';
import { isSameOriginRequest } from '@/core/security/origin';

import { isAllowedType, MAX_UPLOAD_BYTES, type UploadResult, type UploadType } from '../limits';

/** Multipart framing allowance on top of the file size limit. */
const MAX_BODY_BYTES = MAX_UPLOAD_BYTES + 64 * 1024;

/** Bound actual bytes even when Content-Length is missing or wrong. */
async function readBody(body: ReadableStream<Uint8Array>): Promise<Buffer<ArrayBuffer> | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        // Cancel without waiting for any other branch of Next.js's cloned request.
        void reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((value, index) => bytes[offset + index] === value);

/**
 * Checks that the content matches the declared type, so a renamed file cannot pass as another
 * type. Text must be valid UTF-8 without NUL bytes.
 */
export function contentMatchesType(bytes: Uint8Array, type: UploadType): boolean {
  switch (type) {
    case 'image/png':
      return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/jpeg':
      return startsWith(bytes, [0xff, 0xd8, 0xff]);
    case 'image/webp':
      return (
        startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
        startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
      );
    case 'application/pdf':
      return startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]);
    case 'text/plain':
      if (bytes.includes(0)) return false;
      try {
        new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        return true;
      } catch {
        return false;
      }
  }
}

/**
 * POST /api/uploads: accepts one file and returns its metadata and SHA-256. Nothing is stored;
 * replace the body of this handler with your storage. A state-changing Route Handler, so it
 * checks the Origin itself (security.md#web), limits size before and after parsing, and
 * verifies the content type by signature.
 */
export async function handleUpload(request: Request): Promise<Response> {
  const requestId = request.headers.get(REQUEST_ID_HEADER) ?? undefined;
  const log = getLogger().child({ requestId, route: 'uploads' });
  const problem = (status: number, code: string, title: string) =>
    problemResponse({ status, code, title, ...(requestId ? { requestId } : {}) });

  if (!isSameOriginRequest(request, getServerEnv().SITE_URL)) {
    log.warn('upload rejected', { reason: 'cross-origin' });
    return problem(403, 'CROSS_ORIGIN_REQUEST', 'Cross-origin request rejected');
  }
  const declaredLength = Number(request.headers.get('content-length') ?? Number.NaN);
  if (declaredLength > MAX_BODY_BYTES) {
    return problem(413, 'FILE_TOO_LARGE', 'File too large');
  }
  const contentType = request.headers.get('content-type');
  if (!contentType?.startsWith('multipart/form-data')) {
    return problem(415, 'UNSUPPORTED_MEDIA_TYPE', 'Expected multipart/form-data');
  }
  if (!request.body) return problem(400, 'MALFORMED_REQUEST', 'Malformed multipart body');

  let form: FormData;
  try {
    const body = await readBody(request.body);
    if (!body) return problem(413, 'FILE_TOO_LARGE', 'File too large');
    form = await new Response(body, { headers: { 'content-type': contentType } }).formData();
  } catch {
    return problem(400, 'MALFORMED_REQUEST', 'Malformed multipart body');
  }
  const files = [...form.values()].filter((entry) => entry instanceof File);
  if (files.length > 1) return problem(422, 'FILE_REQUIRED', 'Exactly one file is allowed');
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return problem(422, 'FILE_REQUIRED', 'A non-empty file field is required');
  }
  if (file.size > MAX_UPLOAD_BYTES) return problem(413, 'FILE_TOO_LARGE', 'File too large');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isAllowedType(file.type) || !contentMatchesType(bytes, file.type)) {
    log.warn('upload rejected', { reason: 'type', declaredType: file.type });
    return problem(415, 'UNSUPPORTED_FILE_TYPE', 'File type not allowed');
  }

  const result: UploadResult = {
    name: file.name.slice(0, 255),
    size: file.size,
    type: file.type,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  log.info('upload received', { size: result.size, type: result.type });
  return Response.json(result, { status: 201, headers: { 'cache-control': 'no-store' } });
}
