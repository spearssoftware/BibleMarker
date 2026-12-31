import { useCallback, useMemo, useState } from 'react';
import { useBibleStore } from '@/stores/bibleStore';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import { markDayComplete } from '@/components/ReadingPlans/planActions';
import { showPlanPage, useEffectiveMode } from '@/lib/appMode';
import { chapterPlanEntries } from '@/lib/readingPlans';
import type { ChapterPlanEntry } from '@/lib/readingPlans';

const NONE: ChapterPlanEntry[] = [];

/**
 * In Plan mode, the reading plans that apply to the open chapter, plus the action
 * that completes a plan's day from the chapter's end and returns to the plan page.
 */
export function useReaderPlans(book: string, chapter: number) {
  const plans = useReadingPlanStore((s) => s.plans);
  const dayRows = useReadingPlanStore((s) => s.dayRows);
  const chapterRows = useReadingPlanStore((s) => s.chapterRows);
  const picked = useReadingPlanStore((s) => s.pickedDay);
  const inPlanMode = useEffectiveMode() === 'plan';
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

  const entries = useMemo(
    () => (inPlanMode ? chapterPlanEntries({ plans, dayRows, chapterRows, book, chapter, picked }) : NONE),
    [inPlanMode, plans, dayRows, chapterRows, book, chapter, picked]
  );

  const complete = useCallback(
    async (planId: string, day: number) => {
      setPending((cur) => new Set(cur).add(planId));
      const ok = await markDayComplete(planId, day);
      setPending((cur) => {
        const next = new Set(cur);
        next.delete(planId);
        return next;
      });
      const { currentBook, currentChapter } = useBibleStore.getState();
      if (ok && currentBook === book && currentChapter === chapter) showPlanPage();
    },
    [book, chapter]
  );

  return { entries, complete, pending };
}
