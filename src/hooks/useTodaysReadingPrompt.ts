import { useEffect, useMemo } from 'react';
import { todaysReadings } from '@/lib/readingPlans';
import type { DueReading } from '@/lib/readingPlans';
import { useTodayLocal } from '@/hooks/useTodayLocal';
import { useBibleStore } from '@/stores/bibleStore';
import { useChromeStore } from '@/stores/chromeStore';
import { usePanelStore } from '@/stores/panelStore';
import { useReadingPlanStore } from '@/stores/readingPlanStore';

export interface TodaysReadingPrompt {
  first: DueReading;
  /** How many other plans also have a reading due today. */
  others: number;
  dismiss: () => void;
}

/**
 * Today's plan reading, while it is worth pointing out: not once the reader has
 * one of today's chapters open, has the plans panel open, or closed the prompt today.
 */
export function useTodaysReadingPrompt(enabled: boolean): TodaysReadingPrompt | null {
  const plans = useReadingPlanStore((s) => s.plans);
  const dayRows = useReadingPlanStore((s) => s.dayRows);
  const dismissedOn = useReadingPlanStore((s) => s.promptDismissedOn);
  const dismissPrompt = useReadingPlanStore((s) => s.dismissPrompt);
  const book = useBibleStore((s) => s.currentBook);
  const chapter = useBibleStore((s) => s.currentChapter);
  const plansPanelOpen = usePanelStore((s) => s.activePanel === 'plans' && !s.isCollapsed);
  const today = useTodayLocal();

  const due = useMemo(() => todaysReadings(plans, dayRows, today), [plans, dayRows, today]);
  const reading = due.some((d) => d.reading.chapters.some((c) => c.bookId === book && c.chapter === chapter));
  const visible = enabled && due.length > 0 && !reading && !plansPanelOpen && dismissedOn !== today;

  // The prompt rides with the top bar, which may be scrolled away when a new day starts.
  useEffect(() => {
    if (visible) useChromeStore.getState().reveal();
  }, [visible, today]);

  if (!visible) return null;
  return { first: due[0], others: due.length - 1, dismiss: () => dismissPrompt(today) };
}
