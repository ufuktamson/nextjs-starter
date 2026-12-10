import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { SettingsPage } from '@/features/settings';
import { RestoreTips } from '@/features/tips'; // @module state

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Settings'))('title') };
}

export default function Page() {
  const sections: ReactNode[] = [];
  sections.push(<RestoreTips key="tips" />); // @module state
  return <SettingsPage>{sections}</SettingsPage>;
}
