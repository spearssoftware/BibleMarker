import { useEffect, useMemo } from 'react';
import { chapterPlanEntries, todaysReadings } from '@/lib/readingPlans';
import type { DueReading, ScheduleDay } from '@/lib/readingPlans';
import { useTodayLocal } from '@/hooks/useTodayLocal';
import { useBibleStore } from '@/stores/bibleStore';
import { useChromeStore } from '@/stores/chromeStore';
import { usePanelStore } from '@/stores/panelStore';
import { useReadingPlanStore } from '@/stores/readingPlanStore';

export interface TodaysReadingPrompt {
  first: DueReading;
  /** The day's reading is done but the plan is behind: a quieter offer to read on. */
  readOn: boolean;
  /** How many other plans also have a reading due today. */
  others: number;
  dismiss: () => void;
}

const isReadOn = (d: DueReading) => d.finishedToday.length > 0;

/**
 * Today's plan reading, while it is worth pointing out: not once the reader has
 * one of today's chapters open, has the plans panel open, closed the prompt today, or
 * turned it off in the ⋯ menu or Settings.
 */
export function useTodaysReadingPrompt(enabled: boolean): TodaysReadingPrompt | null {
  const plans = useReadingPlanStore((s) => s.plans);
  const dayRows = useReadingPlanStore((s) => s.dayRows);
  const dismissedOn = useReadingPlanStore((s) => s.promptDismissedOn);
  const promptEnabled = useReadingPlanStore((s) => s.promptEnabled);
  const dismissPrompt = useReadingPlanStore((s) => s.dismissPrompt);
  const book = useBibleStore((s) => s.currentBook);
  const chapter = useBibleStore((s) => s.currentChapter);
  const plansPanelOpen = usePanelStore((s) => s.activePanel === 'plans' && !s.isCollapsed);
  const today = useTodayLocal();

  const due = useMemo(() => todaysReadings(plans, dayRows, today), [plans, dayRows, today]);
  const isOpen = (day: ScheduleDay) => day.chapters.some((c) => c.bookId === book && c.chapter === chapter);
  const picked = useReadingPlanStore((s) => s.pickedDay);
  // Covers a day picked out of order as well as the plans' current days.
  const reading = useMemo(
    () => chapterPlanEntries({ plans, dayRows, book, chapter, today, justCompleted: {}, picked }).length > 0,
    [plans, dayRows, book, chapter, today, picked]
  );
  // The end of a chapter finished today has its own "Read on".
  const offers = due.filter((d) => !d.finishedToday.some(isOpen));
  const visible = enabled && promptEnabled && offers.length > 0 && !reading && !plansPanelOpen && dismissedOn !== today;
  const readOn = visible && isReadOn(offers[0]);

  // The prompt rides with the top bar, which may be scrolled away when a new day starts.
  useEffect(() => {
    if (visible && !readOn) useChromeStore.getState().reveal();
  }, [visible, readOn, today]);

  if (!visible) return null;
  return {
    first: offers[0],
    readOn,
    others: offers.slice(1).filter((d) => !isReadOn(d)).length,
    dismiss: () => dismissPrompt(today),
  };
}
