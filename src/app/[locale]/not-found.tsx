import { getTranslations } from 'next-intl/server';

import { Link } from '@/core/i18n';
import { Button } from '@/core/ui/button';

export default async function NotFound() {
  const t = await getTranslations('Errors');
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">{t('notFoundTitle')}</h1>
      <p className="text-muted-foreground">{t('notFoundDescription')}</p>
      <Button asChild>
        <Link href="/">{t('backHome')}</Link>
      </Button>
    </div>
  );
}
