import { getTranslations } from 'next-intl/server';

import { clientEnv } from '@/core/config/env.client';
import { site } from '@/core/config/site';

export async function SiteFooter() {
  const t = await getTranslations('Layout');
  const env = clientEnv.NEXT_PUBLIC_APP_ENV;
  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-sm text-muted-foreground">
        <p>{t('copyright', { year: new Date().getFullYear(), name: site.displayName })}</p>
        {env === 'production' ? null : (
          <p className="rounded-md border px-2 py-0.5 text-xs font-medium">
            {t('environment', { env })}
          </p>
        )}
      </div>
    </footer>
  );
}
