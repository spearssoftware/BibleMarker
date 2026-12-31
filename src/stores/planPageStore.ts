/**
 * Whether Plan mode shows its own page or the text of a reading opened from it.
 * Per session: the app opens on the page. Ignored in the other modes.
 */

import { create } from 'zustand';

interface PlanPageState {
  open: boolean;
  /** Goes up each time the page is asked for, so asking again returns it to today's reading. */
  visit: number;
  show: () => void;
  hide: () => void;
}

export const usePlanPageStore = create<PlanPageState>()((set) => ({
  open: true,
  visit: 0,
  show: () => set((s) => ({ open: true, visit: s.visit + 1 })),
  hide: () => set({ open: false }),
}));
