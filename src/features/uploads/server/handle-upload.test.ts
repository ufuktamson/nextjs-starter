import { createHash } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MAX_UPLOAD_BYTES } from '../limits';
import { contentMatchesType, handleUpload } from './handle-upload';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const SAME_ORIGIN = { host: 'localhost:3000', origin: 'http://localhost:3000' };

function post(file: File | null, headers: Record<string, string> = SAME_ORIGIN) {
  const body = new FormData();
  if (file) body.set('file', file);
  return new Request('http://localhost:3000/api/uploads', {
    method: 'POST',
    headers: { 'x-request-id': 'req-upload-1', ...headers },
    body,
  });
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('POST /api/uploads', () => {
  it('returns metadata and the SHA-256 of a valid file', async () => {
    const response = await handleUpload(post(new File([PNG], 'pixel.png', { type: 'image/png' })));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      name: 'pixel.png',
      size: PNG.length,
      type: 'image/png',
      sha256: createHash('sha256').update(PNG).digest('hex'),
    });
  });

  it('rejects cross-origin requests before reading the body (CSRF)', async () => {
    const response = await handleUpload(
      post(new File([PNG], 'x.png', { type: 'image/png' }), {
        host: 'localhost:3000',
        origin: 'https://evil.example',
      }),
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: 'CROSS_ORIGIN_REQUEST',
      requestId: 'req-upload-1',
    });
  });

  it('rejects oversized files by declared length and by actual size', async () => {
    const declared = new Request('http://localhost:3000/api/uploads', {
      method: 'POST',
      headers: { ...SAME_ORIGIN, 'content-length': String(MAX_UPLOAD_BYTES * 2) },
    });
    expect((await handleUpload(declared)).status).toBe(413);
    const big = new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], 'big.txt', { type: 'text/plain' });
    const response = await handleUpload(post(big));
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ code: 'FILE_TOO_LARGE' });
  });

  it.each([undefined, '100'])('caps the streamed body with Content-Length %s', async (length) => {
    const headers = new Headers({
      ...SAME_ORIGIN,
      'content-type': 'multipart/form-data; boundary=bounded-test',
    });
    if (length) headers.set('content-length', length);
    const cancel = vi.fn();
    let pieces = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pieces++;
        controller.enqueue(new Uint8Array(128 * 1024));
      },
      cancel,
    });
    const init = { method: 'POST', headers, body, duplex: 'half' } as const;
    const response = await handleUpload(new Request('http://localhost:3000/api/uploads', init));
    expect(response.status).toBe(413);
    expect(pieces).toBeLessThan(20);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('rejects multiple files, including files in another field', async () => {
    const body = new FormData();
    body.set('file', new File(['one'], 'one.txt', { type: 'text/plain' }));
    body.set('extra', new File(['two'], 'two.txt', { type: 'text/plain' }));
    const response = await handleUpload(
      new Request('http://localhost:3000/api/uploads', {
        method: 'POST',
        headers: SAME_ORIGIN,
        body,
      }),
    );
    expect(response.status).toBe(422);
  });

  it('rejects disallowed types and content that does not match its declared type', async () => {
    const html = await handleUpload(post(new File(['<script>'], 'x.html', { type: 'text/html' })));
    expect(html.status).toBe(415);
    const fakePng = await handleUpload(
      post(new File(['not a png'], 'x.png', { type: 'image/png' })),
    );
    expect(fakePng.status).toBe(415);
    expect(await fakePng.json()).toMatchObject({ code: 'UNSUPPORTED_FILE_TYPE' });
  });

  it('requires a multipart body with a non-empty file', async () => {
    const json = new Request('http://localhost:3000/api/uploads', {
      method: 'POST',
      headers: { ...SAME_ORIGIN, 'content-type': 'application/json' },
      body: '{}',
    });
    expect((await handleUpload(json)).status).toBe(415);
    expect((await handleUpload(post(null))).status).toBe(422);
    expect(
      (await handleUpload(post(new File([], 'empty.txt', { type: 'text/plain' })))).status,
    ).toBe(422);
    const broken = new Request('http://localhost:3000/api/uploads', {
      method: 'POST',
      headers: { ...SAME_ORIGIN, 'content-type': 'multipart/form-data; boundary=x' },
      body: 'garbage',
    });
    expect((await handleUpload(broken)).status).toBe(400);
  });
});

describe('contentMatchesType', () => {
  const bytes = (...values: number[]) => new Uint8Array(values);
  it.each([
    ['image/jpeg', bytes(0xff, 0xd8, 0xff, 0xe0), true],
    ['image/jpeg', bytes(0x00, 0xd8, 0xff), false],
    ['image/webp', new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '), true],
    ['image/webp', new TextEncoder().encode('RIFF\0\0\0\0WAVEfmt '), false],
    ['application/pdf', new TextEncoder().encode('%PDF-1.7'), true],
    ['text/plain', new TextEncoder().encode('Merhaba dünya'), true],
    ['text/plain', bytes(0x68, 0x00, 0x69), false],
    ['text/plain', bytes(0xc3, 0x28), false],
  ] as const)('%s %#', (type, content, expected) => {
    expect(contentMatchesType(content, type)).toBe(expected);
  });
});
