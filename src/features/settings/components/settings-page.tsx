import { Check } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { getPathname, localeNames, locales } from '@/core/i18n';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/core/ui/card';
import { cn } from '@/core/ui/cn';

import { ThemePicker } from '../client/theme-picker';

/** Settings page. `children` are optional module sections placed by the composition root. */
export async function SettingsPage({ children }: { children?: ReactNode }) {
  const [t, current] = await Promise.all([getTranslations('Settings'), getLocale()]);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('intro')}</p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="language-heading">{t('languageHeading')}</h2>
          </CardTitle>
          <CardDescription>{t('languageDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul aria-labelledby="language-heading" className="flex flex-wrap gap-2">
            {locales.map((locale) => {
              const active = locale === current;
              // A new document gives the theme bootstrap its own CSP nonce.
              // The explicit prefix also lets next-intl update the locale cookie.
              return (
                <li key={locale}>
                  <a
                    href={getPathname({ href: '/settings', locale, forcePrefix: true })}
                    lang={locale}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex h-9 items-center gap-2 rounded-md border px-4 text-sm font-medium',
                      'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                      active ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
                    )}
                  >
                    {active ? <Check aria-hidden className="size-4" /> : null}
                    {localeNames[locale]}
                    {active ? <span className="sr-only">({t('current')})</span> : null}
                  </a>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="theme-heading">{t('themeHeading')}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ThemePicker labelledBy="theme-heading" />
        </CardContent>
      </Card>
      {children}
    </div>
  );
}
