'use client';

import type { ReactNode } from 'react';

import { Link, usePathname } from '@/core/i18n';
import { cn } from '@/core/ui/cn';

/** A navigation link that marks the current page for assistive technology. */
export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const pathname = usePathname();
  const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'rounded-md px-3 py-2 text-sm font-medium',
        'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        active ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </Link>
  );
}
