'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { reportError } from '@/core/errors/report-error';
import { Button } from '@/core/ui/button';

/** Segment error boundary: reports the error and offers a retry without a full reload. */
export default function SegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('Errors');
  useEffect(() => {
    reportError(error, { boundary: 'locale-segment' });
  }, [error]);

  return (
    <div role="alert" className="flex flex-col items-start gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
      <p className="text-muted-foreground">{t('description')}</p>
      {error.digest ? (
        <p className="font-mono text-sm">{t('reference', { digest: error.digest })}</p>
      ) : null}
      <Button onClick={reset}>{t('retry')}</Button>
    </div>
  );
}
