import { getTranslations } from 'next-intl/server';

import { Card, CardContent } from '@/core/ui/card';

import { FeedbackForm } from '../client/feedback-form';
import { submitFeedback } from '../server/actions';

export async function FeedbackPage() {
  const t = await getTranslations('Feedback');
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('intro')}</p>
      </header>
      <Card>
        <CardContent>
          <FeedbackForm action={submitFeedback} />
        </CardContent>
      </Card>
    </div>
  );
}
