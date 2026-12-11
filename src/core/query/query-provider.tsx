'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { isAppError } from '../errors/app-error';

/** Retries transient failures twice; never retries client errors (4xx). */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (isAppError(error) && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: shouldRetry, refetchOnWindowFocus: true },
      mutations: { retry: false },
    },
  });
}

/**
 * TanStack Query for Client Components that need client-side server state (polling, refetch on
 * focus). Server Components fetch on the server instead. One client per browser tab.
 * The auth module's AccountBoundary remounts it when the account changes. // @module auth
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
