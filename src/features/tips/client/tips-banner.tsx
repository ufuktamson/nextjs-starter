'use client';

import { Lightbulb, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/core/ui/button';

import { TIP_IDS, useTipsHydrated, useTipsStore } from '../store';

/** Dismissible tips on Home. Dismissals persist in this browser and survive reloads. */
export function TipsBanner() {
  const t = useTranslations('Tips');
  const hydrated = useTipsHydrated();
  const dismissed = useTipsStore((state) => state.dismissed);
  const dismiss = useTipsStore((state) => state.dismiss);
  if (!hydrated) return null;
  const visible = TIP_IDS.filter((id) => !dismissed.includes(id));
  if (visible.length === 0) return null;

  return (
    <section aria-labelledby="tips-title" className="rounded-xl border bg-muted/50 p-4">
      <h2 id="tips-title" className="mb-3 flex items-center gap-2 font-semibold">
        <Lightbulb aria-hidden className="size-4" />
        {t('title')}
      </h2>
      <ul className="flex flex-col gap-2">
        {visible.map((id) => (
          <li key={id} className="flex items-start justify-between gap-3">
            <p className="text-sm">{t(`items.${id}`)}</p>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                dismiss(id);
              }}
              aria-label={t('dismiss', { tip: t(`items.${id}`) })}
            >
              <X aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
