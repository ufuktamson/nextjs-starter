'use client';

import { ThemeProvider } from 'next-themes';
import type { ReactNode } from 'react';

import { QueryProvider } from '@/core/query/query-provider'; // @module query

type Wrapper = (node: ReactNode) => ReactNode;

/** Client-side providers. Optional modules add theirs on tagged lines. */
export function Providers({ nonce, children }: { nonce: string | undefined; children: ReactNode }) {
  const wrappers: Wrapper[] = [];
  wrappers.push((node) => <QueryProvider>{node}</QueryProvider>); // @module query
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      nonce={nonce}
    >
      {wrappers.reduce<ReactNode>((node, wrap) => wrap(node), children)}
    </ThemeProvider>
  );
}
