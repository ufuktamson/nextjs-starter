import { afterEach, describe, expect, it } from 'vitest';

import { startServer } from '@/test/servers';

import { uploadFile } from './upload-client';

let server: Awaited<ReturnType<typeof startServer>> | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('uploadFile (Axios)', () => {
  it('posts multipart form data and reports progress up to 100%', async () => {
    let received = '';
    server = await startServer((req, res) => {
      received = `${req.method ?? ''} ${req.url ?? ''} ${String(req.headers['content-type'])} ${req.body}`;
      res
        .writeHead(201, { 'content-type': 'application/json' })
        .end('{"name":"a.txt","size":5,"type":"text/plain","sha256":"x"}');
    });
    const progress: number[] = [];
    const result = await uploadFile(new File(['hello'], 'a.txt', { type: 'text/plain' }), {
      baseURL: server.url,
      onProgress: (percent) => progress.push(percent),
    });
    expect(result).toMatchObject({ name: 'a.txt', size: 5 });
    expect(received).toMatch(/^POST \/api\/uploads multipart\/form-data; boundary=/);
    expect(received).toContain('filename="a.txt"');
    expect(progress.at(-1)).toBe(100);
  });

  it('turns a Problem Details response into an AppError', async () => {
    server = await startServer((_req, res) => {
      res
        .writeHead(413, { 'content-type': 'application/problem+json', 'x-request-id': 'req-u' })
        .end(
          '{"type":"about:blank","title":"File too large","status":413,"code":"FILE_TOO_LARGE"}',
        );
    });
    await expect(
      uploadFile(new File(['x'], 'a.txt', { type: 'text/plain' }), { baseURL: server.url }),
    ).rejects.toMatchObject({ code: 'FILE_TOO_LARGE', status: 413, requestId: 'req-u' });
  });

  it('reports cancellation and missing responses distinctly', async () => {
    server = await startServer(() => undefined);
    const controller = new AbortController();
    const pending = uploadFile(new File(['x'], 'a.txt'), {
      baseURL: server.url,
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'ABORTED' });
    const closedUrl = server.url;
    await server.close();
    server = undefined;
    await expect(
      uploadFile(new File(['x'], 'a.txt'), { baseURL: closedUrl }),
    ).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: 0,
    });
  });
});
