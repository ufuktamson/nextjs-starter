import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SignInPage } from '@/features/auth';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Auth.signIn'))('title') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <SignInPage searchParams={await searchParams} />;
}
