import { BIBLE_BOOKS, getBookById } from '@/types/bible';
import type { ReadingPlan } from '@/types/readingPlan';
import { bookName, isValidScope, selectionName } from './chapters';
import type { ChapterRef } from './chapters';
import type { ScheduleDay } from './schedule';

/** Whether `b` is the chapter after `a` in the Bible, across a book's end too. */
function follows(a: ChapterRef, b: ChapterRef): boolean {
  if (a.bookId === b.bookId) return b.chapter === a.chapter + 1;
  const book = getBookById(a.bookId);
  if (!book || a.chapter !== book.chapters || b.chapter !== 1) return false;
  return BIBLE_BOOKS[BIBLE_BOOKS.indexOf(book) + 1]?.id === b.bookId;
}

/**
 * "John 5", "John 5–6" or "Genesis 50 – Exodus 2". Chapters that do not follow on, as in a
 * chronological plan, are listed: "1 Samuel 23; Psalms 54, 11–13".
 */
export function readingLabel({ chapters }: ScheduleDay): string {
  const runs: { first: ChapterRef; last: ChapterRef }[] = [];
  for (const chapter of chapters) {
    const run = runs[runs.length - 1];
    if (run && follows(run.last, chapter)) run.last = chapter;
    else runs.push({ first: chapter, last: chapter });
  }
  return runs
    .map(({ first, last }, i) => {
      const sameBook = runs[i - 1]?.last.bookId === first.bookId;
      const lead = i === 0 ? '' : sameBook ? ', ' : '; ';
      const start = sameBook ? `${first.chapter}` : `${bookName(first.bookId)} ${first.chapter}`;
      if (first.bookId !== last.bookId) return `${lead}${start} – ${bookName(last.bookId)} ${last.chapter}`;
      return first.chapter === last.chapter ? `${lead}${start}` : `${lead}${start}–${last.chapter}`;
    })
    .join('');
}

export function planName(plan: Pick<ReadingPlan, 'scope' | 'days'>): string {
  const selection = isValidScope(plan.scope) ? selectionName(plan.scope) : 'Reading plan';
  return `${selection} in ${plan.days} ${plan.days === 1 ? 'day' : 'days'}`;
}

export function daysBehindLabel(days: number): string {
  return days === 1 ? '1 day behind' : `${days} days behind`;
}
