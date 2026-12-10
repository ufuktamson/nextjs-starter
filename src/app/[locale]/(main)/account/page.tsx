import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AccountPage } from '@/features/auth';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Auth.account'))('title'), robots: { index: false } };
}

export default function Page() {
  return <AccountPage />;
}
