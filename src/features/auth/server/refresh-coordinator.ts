import 'server-only';

import type { TokenPair } from '../api/types';
import { tokenKey } from './session-codec';

type Refresh = (refreshToken: string) => Promise<TokenPair>;

export interface RefreshCoordinator {
  refresh: (
    refreshToken: string,
    call: Refresh,
  ) => Promise<{ pair: TokenPair; ownsWrite: boolean }>;
  /** True while this process remembers a successful rotation of this refresh token. */
  rotatedRecently: (refreshToken: string) => boolean;
}

const REUSE_WINDOW_MS = 10_000;

/**
 * Single-flight refresh per refresh token (api-contracts.md, "Client behavior"). Concurrent
 * requests carrying the same refresh token share one API call, and requests that arrive shortly
 * afterwards with the old token receive the same rotated pair instead of triggering
 * REFRESH_TOKEN_SUPERSEDED. Entries are keyed by a hash of the token: a caller can only ever
 * receive the pair that its own refresh token produced, so accounts never mix.
 */
export function createRefreshCoordinator(now: () => number = Date.now): RefreshCoordinator {
  const inFlight = new Map<string, Promise<TokenPair>>();
  const recent = new Map<string, { pair: TokenPair; until: number }>();

  return {
    async refresh(refreshToken, call) {
      const key = tokenKey(refreshToken);
      for (const [entry, value] of recent) if (value.until <= now()) recent.delete(entry);
      const reused = recent.get(key);
      if (reused) return { pair: reused.pair, ownsWrite: false };
      const pending = inFlight.get(key);
      if (pending) return { pair: await pending, ownsWrite: false };
      const promise = call(refreshToken)
        .then((pair) => {
          recent.set(key, { pair, until: now() + REUSE_WINDOW_MS });
          return pair;
        })
        .finally(() => inFlight.delete(key));
      inFlight.set(key, promise);
      return { pair: await promise, ownsWrite: true };
    },
    rotatedRecently(refreshToken) {
      return (recent.get(tokenKey(refreshToken))?.until ?? 0) > now();
    },
  };
}

const COORDINATOR = Symbol.for('tamson.auth.refreshCoordinator');

/** The process-wide coordinator, shared by every route bundle. */
export function getRefreshCoordinator(): RefreshCoordinator {
  const store = globalThis as typeof globalThis & { [COORDINATOR]?: RefreshCoordinator };
  store[COORDINATOR] ??= createRefreshCoordinator();
  return store[COORDINATOR];
}
