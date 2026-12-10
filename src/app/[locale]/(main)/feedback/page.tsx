import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { FeedbackPage } from '@/features/feedback';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Feedback'))('title') };
}

export default function Page() {
  return <FeedbackPage />;
}
