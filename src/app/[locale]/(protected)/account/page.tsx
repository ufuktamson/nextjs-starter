import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AccountPage } from '@/features/auth';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Auth.account'))('title'), robots: { index: false } };
}

// (protected) has no loading.tsx on purpose: requireUser() must redirect before streaming starts
// so that a signed-out request gets a real 307 instead of a 200 with a client-side redirect.
export default function Page() {
  return <AccountPage />;
}
