import { Fragment, type ReactNode } from 'react';

import { readSession } from '../server/session-store';
import { accountScope } from '../server/session-codec';

/**
 * Account isolation for client state: when the signed-in account changes, the key changes and
 * React remounts everything below, so caches and component state from the previous account
 * (for example a TanStack Query cache) are discarded.
 */
export async function AccountBoundary({ children }: { children: ReactNode }) {
  const session = await readSession();
  return <Fragment key={session ? accountScope(session.userId) : 'anonymous'}>{children}</Fragment>;
}
