import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { QueryProvider, shouldRetry } from '@/core/query/query-provider';
import { AppError } from '@/core/errors/app-error';
import { renderWithIntl } from '@/test/intl';

import messages from '../messages/en.json';
import { ServiceStatus } from './service-status';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' },
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderStatus() {
  renderWithIntl(
    <QueryProvider>
      <ServiceStatus intervalMs={60_000} />
    </QueryProvider>,
    messages,
  );
}

describe('ServiceStatus', () => {
  it('shows the server as online with its uptime', async () => {
    const fetch = vi.fn((_input: string) =>
      Promise.resolve(json(200, { status: 'ok', uptimeSeconds: 185 })),
    );
    vi.stubGlobal('fetch', fetch);
    renderStatus();
    expect(screen.getByRole('status')).toHaveTextContent('Checking…');
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Online');
    });
    expect(screen.getByRole('status')).toHaveTextContent('up 3 minutes');
    expect(screen.getByText(/Last checked at/)).toBeInTheDocument();
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/health');
  });

  it('shows the server as unreachable when the request fails, and checks again on demand', async () => {
    const fetch = vi
      .fn<() => Promise<Response>>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(json(200, { status: 'ok', uptimeSeconds: 30 }));
    vi.stubGlobal('fetch', fetch);
    renderStatus();
    await waitFor(
      () => {
        expect(screen.getByRole('status')).toHaveTextContent('Unreachable');
      },
      { timeout: 10_000 },
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Check now' }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('up less than a minute');
    });
  }, 15_000);
});

describe('query defaults', () => {
  it('retries transient failures twice and never retries client errors', () => {
    const notFound = new AppError({ code: 'HTTP_404', status: 404, message: 'x' });
    const outage = new AppError({ code: 'HTTP_503', status: 503, message: 'x' });
    expect(shouldRetry(0, notFound)).toBe(false);
    expect(shouldRetry(0, outage)).toBe(true);
    expect(shouldRetry(1, new TypeError('offline'))).toBe(true);
    expect(shouldRetry(2, outage)).toBe(false);
  });
});
