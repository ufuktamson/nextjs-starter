import { getTranslations } from 'next-intl/server';

import { Skeleton } from '@/core/ui/skeleton';

export default async function Loading() {
  const t = await getTranslations('Common');
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">{t('loading')}</span>
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-5 w-full" />
      <Skeleton className="h-5 w-5/6" />
    </div>
  );
}
