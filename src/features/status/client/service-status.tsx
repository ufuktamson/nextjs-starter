'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity, RefreshCw } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { fetchJson } from '@/core/query/fetch-json';
import { Button } from '@/core/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/core/ui/card';
import { cn } from '@/core/ui/cn';

interface Health {
  status: 'ok';
  uptimeSeconds: number;
}

export const healthQueryKey = ['health'] as const;

/**
 * Live server status, polled every 30 seconds and refreshed when the tab regains focus. This is
 * the kind of client-side server state a Server Component cannot provide.
 */
export function ServiceStatus({ intervalMs = 30_000 }: { intervalMs?: number }) {
  const t = useTranslations('Status');
  const format = useFormatter();
  const { data, isPending, isError, isFetching, dataUpdatedAt, refetch } = useQuery({
    queryKey: healthQueryKey,
    queryFn: ({ signal }) => fetchJson<Health>('/api/health', { signal, cache: 'no-store' }),
    refetchInterval: intervalMs,
  });

  const online = !isError && data?.status === 'ok';
  const state = isPending ? t('checking') : online ? t('online') : t('offline');

  return (
    <section aria-labelledby="service-status-title">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity aria-hidden className="size-4" />
            <h2 id="service-status-title">{t('title')}</h2>
          </CardTitle>
          <CardDescription>{t('description')}</CardDescription>
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw aria-hidden className={cn(isFetching && 'animate-spin')} />
              {t('refresh')}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          <p role="status" aria-live="polite" className="flex items-center gap-2 font-medium">
            <span
              aria-hidden
              className={cn(
                'size-2.5 rounded-full',
                isPending ? 'bg-muted-foreground' : online ? 'bg-success' : 'bg-destructive',
              )}
            />
            {state}
            {online ? (
              <span className="font-normal text-muted-foreground">
                {t('uptime', { minutes: Math.floor(data.uptimeSeconds / 60) })}
              </span>
            ) : null}
          </p>
          {dataUpdatedAt > 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {t('checkedAt', { time: format.dateTime(dataUpdatedAt, { timeStyle: 'medium' }) })}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}
