import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { RegisterPage } from '@/features/auth';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Auth.register'))('title') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <RegisterPage searchParams={await searchParams} />;
}
