import type { ReadingPlanScope } from '@/types';
import { chapterCount } from '@/lib/readingPlans';

/** The longest default for one book: a chapter a day for up to a month. */
const MAX_BOOK_DAYS = 31;

/**
 * The number of days filled in for a selection. A book gets a chapter a day, up to a month; longer
 * selections get about the pace of the Bible in a year.
 */
export function defaultDays(scope: ReadingPlanScope): number {
  switch (scope.kind) {
    case 'bible':
    case 'chronological':
      return 365;
    case 'ot':
      return 270;
    case 'nt':
      return 90;
    case 'book':
      return Math.min(chapterCount(scope), MAX_BOOK_DAYS);
  }
}

const OTHER_DAYS: Record<ReadingPlanScope['kind'], number[]> = {
  bible: [90, 180],
  chronological: [90, 180],
  ot: [90, 180],
  nt: [30, 180],
  book: [7, 14],
};

/** The default and its alternatives, shortest first; empty when there is nothing to choose between. */
export function suggestedDays(scope: ReadingPlanScope): number[] {
  const count = chapterCount(scope);
  const others = OTHER_DAYS[scope.kind].filter((days) => days <= count);
  const all = [...new Set([...others, defaultDays(scope)])].sort((a, b) => a - b);
  return all.length > 1 ? all : [];
}
