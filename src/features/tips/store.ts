import { useEffect, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { site } from '@/core/config/site';

export const TIP_IDS = ['language', 'theme', 'feedback'] as const;
export type TipId = (typeof TIP_IDS)[number];

interface TipsState {
  dismissed: TipId[];
  dismiss: (id: TipId) => void;
  restoreAll: () => void;
}

/**
 * Client state shared by components on different routes (Home shows tips, Settings restores
 * them), persisted in localStorage (no storage during server rendering). Hydration is manual so that server and first client render
 * match; see useTipsHydrated.
 */
export const useTipsStore = create<TipsState>()(
  persist(
    (set) => ({
      dismissed: [],
      dismiss: (id) => {
        set((state) => ({
          dismissed: state.dismissed.includes(id) ? state.dismissed : [...state.dismissed, id],
        }));
      },
      restoreAll: () => {
        set({ dismissed: [] });
      },
    }),
    {
      name: `${site.cookiePrefix}-tips`,
      version: 1,
      storage: createJSONStorage(() => window.localStorage),
      partialize: (state) => ({ dismissed: state.dismissed }),
      skipHydration: true,
    },
  ),
);

const subscribeHydration = (onChange: () => void) =>
  useTipsStore.persist.onFinishHydration(onChange);

/** Loads the stored state after mount and reports when it is available. */
export function useTipsHydrated(): boolean {
  useEffect(() => {
    if (!useTipsStore.persist.hasHydrated()) void useTipsStore.persist.rehydrate();
  }, []);
  return useSyncExternalStore(
    subscribeHydration,
    () => useTipsStore.persist.hasHydrated(),
    () => false,
  );
}
