import { useEffect } from 'react';
import { todayLocal } from '@/lib/readingPlans';
import { useReviewPromptStore } from '@/stores/reviewPromptStore';

/** Counts each day the app is opened or returned to; one spent in the background does not count. */
export function useCountDaysUsed(): void {
  useEffect(() => {
    const record = () => {
      if (document.visibilityState === 'visible') useReviewPromptStore.getState().recordUse(todayLocal());
    };
    record();
    document.addEventListener('visibilitychange', record);
    return () => document.removeEventListener('visibilitychange', record);
  }, []);
}
