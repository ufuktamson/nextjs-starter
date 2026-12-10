'use client';

import type { ReactNode } from 'react';

import { Link, usePathname } from '@/core/i18n';
import { cn } from '@/core/ui/cn';

export function AuthNavLink({ href, children }: { href: string; children: ReactNode }) {
  const active = usePathname().startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'rounded-md border px-3 py-2 text-sm font-medium',
        'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        active ? 'bg-accent text-accent-foreground' : 'hover:bg-accent',
      )}
    >
      {children}
    </Link>
  );
}
