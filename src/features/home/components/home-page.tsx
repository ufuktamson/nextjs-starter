import { ArrowRight, Languages, MessageSquareText } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Link } from '@/core/i18n';
import { Button } from '@/core/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/core/ui/card';

/** Home page. `children` are optional module sections placed by the composition root. */
export async function HomePage({ children }: { children?: ReactNode }) {
  const t = await getTranslations('Home');
  const examples = [
    {
      href: '/feedback',
      title: t('feedbackTitle'),
      description: t('feedbackDescription'),
      icon: MessageSquareText,
    },
    {
      href: '/settings',
      title: t('settingsTitle'),
      description: t('settingsDescription'),
      icon: Languages,
    },
  ] as const;

  return (
    <div className="flex flex-col gap-10">
      <section
        className="flex flex-col gap-4 rounded-2xl border border-l-4 border-l-primary bg-card p-6 sm:p-10"
        aria-labelledby="home-title"
      >
        <h1
          id="home-title"
          className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl"
        >
          {t('title')}
        </h1>
        <p className="max-w-2xl text-lg text-muted-foreground">{t('intro')}</p>
      </section>
      {children}
      <section className="flex flex-col gap-4" aria-labelledby="examples-heading">
        <h2 id="examples-heading" className="text-xl font-semibold">
          {t('examplesHeading')}
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {examples.map(({ href, title, description, icon: Icon }) => (
            <li key={href}>
              <Card className="h-full">
                <CardHeader>
                  <Icon aria-hidden className="size-5 text-muted-foreground" />
                  <CardTitle>
                    <h3>{title}</h3>
                  </CardTitle>
                  <CardDescription>{description}</CardDescription>
                </CardHeader>
                <CardContent className="mt-auto">
                  <Button asChild variant="outline">
                    <Link href={href}>
                      {t('open')}
                      <span className="sr-only">: {title}</span>
                      <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
