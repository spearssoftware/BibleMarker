/**
 * Review Prompt Store
 *
 * What decides whether the app may ask for a store review: how many days it has
 * been used on this device and when it last asked. Device-local and never synced,
 * since each store also counts its prompts per device.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface ReviewPromptState {
  /** Local dates are `YYYY-MM-DD`. */
  daysUsed: number;
  lastUsedOn: string | null;
  lastAskedOn: string | null;
  recordUse: (today: string) => void;
  recordAsk: (today: string) => void;
}

export const useReviewPromptStore = create<ReviewPromptState>()(
  persist(
    (set, get) => ({
      daysUsed: 0,
      lastUsedOn: null,
      lastAskedOn: null,
      recordUse: (today) => {
        if (get().lastUsedOn !== today) set({ daysUsed: get().daysUsed + 1, lastUsedOn: today });
      },
      recordAsk: (today) => set({ lastAskedOn: today }),
    }),
    { name: 'review-prompt' }
  )
);
