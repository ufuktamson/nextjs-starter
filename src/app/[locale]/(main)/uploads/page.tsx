import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { UploadsPage } from '@/features/uploads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Uploads'))('title') };
}

export default function Page() {
  return <UploadsPage />;
}
