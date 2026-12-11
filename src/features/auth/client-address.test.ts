// The auth API client and the client address it reports to the API. The API's rate limits are
// per client: without the visitor's address every web user shares this server's address.
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { nextHeadersMock, request } from '@/test/next-request';

import { createAuthApi } from './api/auth-api';

vi.mock('next/headers', () => nextHeadersMock);

let server: Server;
let baseUrl: string;
const received: IncomingHttpHeaders[] = [];

beforeAll(async () => {
  server = createServer((incoming, response) => {
    received.push(incoming.headers);
    incoming.resume();
    incoming.on('end', () => {
      response
        .writeHead(401, { 'content-type': 'application/problem+json' })
        .end(JSON.stringify({ status: 401, code: 'INVALID_CREDENTIALS', title: 'Unauthorized' }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});
beforeEach(() => {
  received.length = 0;
  request.reset();
});

const signIn = (forwardClientAddress?: boolean) =>
  createAuthApi(baseUrl, forwardClientAddress === undefined ? {} : { forwardClientAddress })
    .createSession({ email: 'ada@example.com', password: 'not the password' })
    .catch((error: unknown) => error);

describe('client address forwarding', () => {
  it('sends the incoming X-Forwarded-For to the API when enabled', async () => {
    request.headers.set('x-forwarded-for', '203.0.113.7, 10.0.0.2');
    await expect(signIn(true)).resolves.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(received[0]?.['x-forwarded-for']).toBe('203.0.113.7, 10.0.0.2');
  });

  it('sends nothing when the incoming request has no X-Forwarded-For', async () => {
    await signIn(true);
    expect(received[0]?.['x-forwarded-for']).toBeUndefined();
  });

  it('never forwards a client-supplied header by default', async () => {
    request.headers.set('x-forwarded-for', '203.0.113.7');
    await signIn();
    expect(received[0]?.['x-forwarded-for']).toBeUndefined();
  });
});
