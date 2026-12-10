'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/core/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/core/ui/card';

import { useTipsHydrated, useTipsStore } from '../store';

/** Settings section that brings back tips dismissed on Home (shared client state). */
export function RestoreTips() {
  const t = useTranslations('Tips');
  const hydrated = useTipsHydrated();
  const count = useTipsStore((state) => state.dismissed.length);
  const restoreAll = useTipsStore((state) => state.restoreAll);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t('settingsTitle')}</h2>
        </CardTitle>
        <CardDescription>{t('settingsDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" onClick={restoreAll} disabled={!hydrated || count === 0}>
          {t('restore', { count: hydrated ? count : 0 })}
        </Button>
      </CardContent>
    </Card>
  );
}
