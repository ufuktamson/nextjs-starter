'use client';

import './globals.css';

import { useEffect } from 'react';

import { reportError } from '@/core/errors/report-error';

import messages from '../../messages/en.json';

/**
 * Last-resort boundary for errors in the root layout, where no providers (and so no locale) are
 * available. It renders the default locale's strings.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = messages.Errors;
  useEffect(() => {
    reportError(error, { boundary: 'global' });
  }, [error]);

  return (
    <html lang="en">
      <body>
        <main role="alert" className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-4 py-16">
          <h1 className="text-3xl font-semibold tracking-tight">{t.title}</h1>
          <p>{t.description}</p>
          {error.digest ? (
            <p className="font-mono text-sm">{t.reference.replace('{digest}', error.digest)}</p>
          ) : null}
          <button type="button" className="rounded-md border px-4 py-2" onClick={reset}>
            {t.retry}
          </button>
        </main>
      </body>
    </html>
  );
}
