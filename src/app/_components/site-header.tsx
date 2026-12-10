import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { site } from '@/core/config/site';
import { Link } from '@/core/i18n';
import { uploadsNavItem } from '@/features/uploads'; // @module uploads

import { NavLink } from './nav-link';

/** Header with the primary navigation. Wraps on narrow screens instead of hiding links. */
export async function SiteHeader({ actions }: { actions?: ReactNode }) {
  const t = await getTranslations('Layout');
  const items = [
    { href: '/', label: t('home') },
    { href: '/feedback', label: t('feedback') },
    { href: '/settings', label: t('settings') },
  ];
  items.splice(-1, 0, await uploadsNavItem()); // @module uploads

  return (
    <header className="border-b">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" className="font-semibold">
          {site.displayName}
        </Link>
        <nav aria-label={t('primaryNavigation')} className="flex flex-wrap items-center gap-1">
          {items.map((item) => (
            <NavLink key={item.href} href={item.href}>
              {item.label}
            </NavLink>
          ))}
          {actions}
        </nav>
      </div>
    </header>
  );
}
