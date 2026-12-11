'use client';

import { ThemeProvider } from 'next-themes';
import { useState, type ReactNode } from 'react';

import { QueryProvider } from '@/core/query/query-provider'; // @module query

type Wrapper = (node: ReactNode) => ReactNode;

/**
 * The CSP nonce of the open document. Later RSC payloads (navigations, Server Action redirects,
 * a remount after an account or locale change) carry the nonce of their own request, which the
 * document's policy does not allow; the theme's inline <style> would then be blocked. Scripts
 * that Next.js rendered into the document keep the document's nonce in their `nonce` property.
 */
function useDocumentNonce(requestNonce: string | undefined): string | undefined {
  const [nonce] = useState(() =>
    typeof document === 'undefined'
      ? requestNonce
      : (document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce ?? requestNonce),
  );
  return nonce;
}

/** Keep the nonce-bearing theme bootstrap outside the account-keyed client subtree. */
export function DocumentTheme({
  nonce,
  children,
}: {
  nonce: string | undefined;
  children: ReactNode;
}) {
  const documentNonce = useDocumentNonce(nonce);
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      nonce={documentNonce}
    >
      {children}
    </ThemeProvider>
  );
}

/** App providers below the account boundary so their state resets with the account. */
export function Providers({ children }: { children: ReactNode }) {
  const wrappers: Wrapper[] = [];
  wrappers.push((node) => <QueryProvider>{node}</QueryProvider>); // @module query
  return wrappers.reduce<ReactNode>((node, wrap) => wrap(node), children);
}
