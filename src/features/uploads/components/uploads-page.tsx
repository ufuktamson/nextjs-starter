import { getTranslations } from 'next-intl/server';

import { Card, CardContent } from '@/core/ui/card';

import { UploadForm } from '../client/upload-form';

export async function UploadsPage() {
  const t = await getTranslations('Uploads');
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('intro')}</p>
      </header>
      <Card>
        <CardContent>
          <UploadForm />
        </CardContent>
      </Card>
    </div>
  );
}

/** Header navigation entry for the composition root. */
export async function uploadsNavItem(): Promise<{ href: string; label: string }> {
  return { href: '/uploads', label: (await getTranslations('Uploads'))('nav') };
}
