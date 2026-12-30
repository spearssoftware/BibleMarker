/**
 * Asks for a store review with the App Store's or Google Play's own prompt.
 *
 * Both stores want the request at a natural stopping point, after real use, and
 * not as the result of a button. Apple rejects custom review prompts, and Google
 * forbids asking anything first, so the app shows nothing of its own. The store
 * decides whether a prompt appears and never says whether one did.
 */

import { daysBetween, todayLocal } from '@/lib/readingPlans';
import { isTauri } from '@/lib/platform';
import { useReviewPromptStore } from '@/stores/reviewPromptStore';

export const MIN_DAYS_USED = 7;
/** Apple shows at most three prompts in 365 days, so asking more often is wasted. */
export const MIN_DAYS_BETWEEN_ASKS = 122;
/** Long enough to see the finished task, and to tell whether the reader is moving on. */
export const SETTLE_MS = 2000;

const SUNDAY = 0;

export interface ReviewHistory {
  daysUsed: number;
  lastAskedOn: string | null;
}

export function mayAskForReview({ daysUsed, lastAskedOn }: ReviewHistory, now: Date = new Date()): boolean {
  // The app is open in church on Sundays, which is no time to be asked.
  if (now.getDay() === SUNDAY) return false;
  if (daysUsed < MIN_DAYS_USED) return false;
  return lastAskedOn === null || daysBetween(lastAskedOn, todayLocal(now)) >= MIN_DAYS_BETWEEN_ASKS;
}

const ACTIVITY = ['pointerdown', 'keydown', 'wheel'] as const;
let cancelPending: (() => void) | null = null;

/**
 * Call when the reader finishes something. Asks for a review shortly after if one
 * is due, unless the reader does anything else first. Never throws.
 */
export function offerReviewSoon(): void {
  if (!isTauri() || !mayAskForReview(useReviewPromptStore.getState())) return;
  cancelPending?.();

  const cancel = () => {
    clearTimeout(timer);
    for (const type of ACTIVITY) window.removeEventListener(type, cancel, true);
    cancelPending = null;
  };
  const timer = setTimeout(() => {
    cancel();
    if (document.visibilityState === 'visible') void requestReview();
  }, SETTLE_MS);
  for (const type of ACTIVITY) window.addEventListener(type, cancel, { capture: true, passive: true });
  cancelPending = cancel;
}

async function requestReview(): Promise<void> {
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    // False on desktop, and when the store could not take the request; a later task tries again.
    if (await invoke<boolean>('request_app_review')) {
      useReviewPromptStore.getState().recordAsk(todayLocal());
    }
  } catch (error) {
    console.warn('[reviewPrompt] Request failed:', error);
  }
}
