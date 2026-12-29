/**
 * Effective mode
 *
 * The stored mode, with an unseeded one read as Read. Kept free of other
 * app-mode helpers so stores can read it without an import cycle.
 * `appMode.ts` re-exports everything here.
 */

import { useAppModeStore, type AppMode } from '@/stores/appModeStore';

export function useEffectiveMode(): AppMode {
  return useAppModeStore(state => state.mode ?? 'read');
}

export function useIsStudyMode(): boolean {
  return useEffectiveMode() === 'study';
}

export function getEffectiveMode(): AppMode {
  return useAppModeStore.getState().mode ?? 'read';
}
