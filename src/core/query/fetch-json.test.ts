import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchJson } from './fetch-json';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchJson', () => {
  it('returns parsed JSON from a same-origin Route Handler', async () => {
    const fetch = vi.fn(() => Promise.resolve(Response.json({ ok: true })));
    vi.stubGlobal('fetch', fetch);
    await expect(fetchJson('/api/x')).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith(
      '/api/x',
      expect.objectContaining({ credentials: 'same-origin' }),
    );
  });

  it('turns Problem Details and missing responses into AppError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response('{"code":"FORBIDDEN","title":"Forbidden","status":403}', {
            status: 403,
            headers: { 'x-request-id': 'req-9' },
          }),
        ),
      ),
    );
    await expect(fetchJson('/api/x')).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
      requestId: 'req-9',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    );
    await expect(fetchJson('/api/x')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });

  it('reports a non-JSON error body by its status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('oops', { status: 502 }))),
    );
    await expect(fetchJson('/api/x')).rejects.toMatchObject({ code: 'HTTP_502' });
  });
});
