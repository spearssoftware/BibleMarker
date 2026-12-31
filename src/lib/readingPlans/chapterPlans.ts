import type { ReadingPlan, ReadingPlanChapter, ReadingPlanDay } from '@/types/readingPlan';
import type { ChapterRef } from './chapters';
import { todayLocal } from './dates';
import { planName } from './labels';
import { completedDays, hasChapterRow, planProgress, sortPlans } from './progress';
import { generateSchedule } from './schedule';
import type { ScheduleDay } from './schedule';

/** A plan whose current day includes the chapter the reader has open. */
export interface ChapterPlanEntry {
  planId: string;
  name: string;
  day: number;
  reading: ScheduleDay;
  /** The next unread chapter of the same day, or null when this is the last one to read. */
  nextInDay: ChapterRef | null;
}

/** A day the reader opened from the plan's screen. */
export interface PickedDay {
  planId: string;
  day: number;
}

interface ChapterPlanInput {
  plans: readonly ReadingPlan[];
  dayRows: readonly ReadingPlanDay[];
  chapterRows?: readonly ReadingPlanChapter[];
  book: string;
  chapter: number;
  /** While incomplete, stands in for its plan's current day on its own chapters. */
  picked?: PickedDay | null;
}

/** The plans that offer something at the end of this chapter, in list order: the day the reader picked, or the plan's current day. */
export function chapterPlanEntries({
  plans,
  dayRows,
  chapterRows = [],
  book,
  chapter,
  picked,
}: ChapterPlanInput): ChapterPlanEntry[] {
  const isOpen = (c: ChapterRef) => c.bookId === book && c.chapter === chapter;
  const entries: ChapterPlanEntry[] = [];
  for (const plan of sortPlans(plans, dayRows)) {
    const progress = planProgress(plan, dayRows, todayLocal());
    if (progress.status !== 'active') continue;
    const pickedReading =
      picked?.planId === plan.id && !completedDays(plan, dayRows).has(picked.day)
        ? generateSchedule(plan.scope, plan.days)[picked.day - 1]
        : undefined;
    const reading = pickedReading?.chapters.some(isOpen) ? pickedReading : progress.reading;
    const index = reading.chapters.findIndex(isOpen);
    if (index < 0) continue;
    entries.push({
      planId: plan.id,
      name: planName(plan),
      day: reading.day,
      reading,
      nextInDay: reading.chapters.slice(index + 1).find((c) => !hasChapterRow(chapterRows, plan.id, c)) ?? null,
    });
  }
  return entries;
}
