'use client';

import { ThemeProvider } from 'next-themes';
import type { ReactNode } from 'react';

/** Client-side providers. Optional modules add theirs on tagged lines. */
export function Providers({ nonce, children }: { nonce: string | undefined; children: ReactNode }) {
  const content = children;
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      nonce={nonce}
    >
      {content}
    </ThemeProvider>
  );
}
