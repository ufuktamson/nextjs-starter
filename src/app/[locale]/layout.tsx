import '../globals.css';

import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { getServerEnv } from '@/core/config/env.server';
import { site } from '@/core/config/site';
import { routing } from '@/core/i18n';
import { AccountBoundary, AuthNav } from '@/features/auth'; // @module auth

import { DocumentTheme, Providers } from '../_components/providers';
import { SiteFooter } from '../_components/site-footer';
import { SiteHeader } from '../_components/site-header';

interface LayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: LayoutProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Metadata' });
  return {
    metadataBase: new URL(getServerEnv().SITE_URL),
    title: { default: site.displayName, template: `%s · ${site.displayName}` },
    description: t('description'),
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
};

export default async function LocaleLayout({ children, params }: LayoutProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  // src/proxy.ts sets a per-request nonce; Next.js applies it to its own scripts.
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const t = await getTranslations('Layout');
  const headerActions: ReactNode[] = [];
  headerActions.push(<AuthNav key="auth" />); // @module auth

  let shell = (
    <Providers>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-background px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t('skipToContent')}
      </a>
      <div className="flex min-h-dvh flex-col">
        <SiteHeader actions={headerActions} />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 outline-none"
        >
          {children}
        </main>
        <SiteFooter />
      </div>
    </Providers>
  );
  shell = <AccountBoundary>{shell}</AccountBoundary>; // @module auth
  shell = <NextIntlClientProvider>{shell}</NextIntlClientProvider>;

  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <DocumentTheme nonce={nonce}>{shell}</DocumentTheme>
      </body>
    </html>
  );
}
