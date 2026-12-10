import { afterEach, describe, expect, it } from 'vitest';

import { startServer } from '@/test/servers';

import { AppError } from '../errors/app-error';
import { createServerFetch } from './server-fetch';

let server: Awaited<ReturnType<typeof startServer>> | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('createServerFetch', () => {
  it('sends JSON with bearer token and request ID, and parses the response', async () => {
    let seen: { method?: string; url?: string; headers?: Record<string, unknown>; body?: string } =
      {};
    server = await startServer((req, res) => {
      seen = { method: req.method, url: req.url, headers: req.headers, body: req.body };
      res.writeHead(201, { 'content-type': 'application/json' }).end('{"id":"n1"}');
    });
    const call = createServerFetch({ baseUrl: server.url });
    const result = await call<{ id: string }>('/v1/notes?draft=1', {
      method: 'POST',
      body: { title: 'Hello' },
      accessToken: 'at_123',
      requestId: 'req-12345678',
    });
    expect(result).toEqual({ id: 'n1' });
    expect(seen).toMatchObject({
      method: 'POST',
      url: '/v1/notes?draft=1',
      body: '{"title":"Hello"}',
    });
    expect(seen.headers).toMatchObject({
      authorization: 'Bearer at_123',
      'x-request-id': 'req-12345678',
      'content-type': 'application/json',
      accept: 'application/json',
    });
  });

  it('returns undefined for 204 and sends no auth header without a token', async () => {
    let authorization: unknown = 'unset';
    server = await startServer((req, res) => {
      authorization = req.headers.authorization;
      res.writeHead(204).end();
    });
    await expect(createServerFetch({ baseUrl: server.url })('/x')).resolves.toBeUndefined();
    expect(authorization).toBeUndefined();
  });

  it('turns Problem Details into an AppError with the API code', async () => {
    server = await startServer((_req, res) => {
      res
        .writeHead(401, { 'content-type': 'application/problem+json', 'x-request-id': 'req-api' })
        .end(
          '{"type":"about:blank","title":"Invalid access token","status":401,"code":"ACCESS_TOKEN_INVALID"}',
        );
    });
    const error = await createServerFetch({ baseUrl: server.url })('/v1/users/me').catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      code: 'ACCESS_TOKEN_INVALID',
      status: 401,
      requestId: 'req-api',
    });
  });

  it('reports a non-JSON error body by status, and a non-JSON success body as INVALID_RESPONSE', async () => {
    server = await startServer((req, res) => {
      if (req.url === '/broken') res.writeHead(502).end('<html>Bad gateway</html>');
      else res.writeHead(200).end('not json');
    });
    const call = createServerFetch({ baseUrl: server.url });
    await expect(call('/broken')).rejects.toMatchObject({ code: 'HTTP_502', status: 502 });
    await expect(call('/ok')).rejects.toMatchObject({ code: 'INVALID_RESPONSE', status: 200 });
  });

  it('reports a missing response as NETWORK_ERROR', async () => {
    const closed = await startServer(() => undefined);
    await closed.close();
    await expect(createServerFetch({ baseUrl: closed.url })('/x')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: 0,
    });
  });

  it('aborts slow responses as TIMEOUT', async () => {
    server = await startServer((_req, res) => {
      setTimeout(() => res.writeHead(200).end('{}'), 500);
    });
    await expect(
      createServerFetch({ baseUrl: server.url, timeoutMs: 50 })('/slow'),
    ).rejects.toMatchObject({ code: 'TIMEOUT', status: 0 });
  });

  it('honors a caller abort signal', async () => {
    server = await startServer((_req, res) => {
      setTimeout(() => res.writeHead(200).end('{}'), 500);
    });
    const controller = new AbortController();
    const pending = createServerFetch({ baseUrl: server.url })('/slow', {
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
});
