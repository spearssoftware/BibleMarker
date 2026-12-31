import { describe, it, expect } from 'vitest';
import type { ReadingPlan, ReadingPlanDay } from '@/types/readingPlan';
import { chapterPlanEntries } from './chapterPlans';

const TODAY = '2026-11-13';

const plan = (overrides: Partial<ReadingPlan> = {}): ReadingPlan => ({
  id: 'p1',
  scope: { kind: 'book', bookId: 'John' },
  days: 21,
  startDate: TODAY,
  scheduleVersion: 1,
  createdAt: new Date(1000),
  updatedAt: new Date(1000),
  ...overrides,
});

const row = (planId: string, day: number): ReadingPlanDay => ({
  id: `${planId}:${day}`,
  planId,
  day,
  completedAt: new Date(0),
  updatedAt: new Date(0),
});

const entries = (
  plans: ReadingPlan[],
  dayRows: ReadingPlanDay[],
  book: string,
  chapter: number
) => chapterPlanEntries({ plans, dayRows, book, chapter });

describe('chapterPlanEntries', () => {
  it('shows the current day on its chapter', () => {
    const [entry] = entries([plan()], [], 'John', 1);
    expect(entry).toMatchObject({ planId: 'p1', name: 'John in 21 days', day: 1, nextInDay: null });
  });

  it('shows nothing for a chapter outside the current day', () => {
    expect(entries([plan()], [], 'John', 2)).toEqual([]);
    expect(entries([plan()], [], 'Gen', 1)).toEqual([]);
  });

  it('offers the next chapter of a multi-chapter day', () => {
    const haggai = plan({ scope: { kind: 'book', bookId: 'Hag' }, days: 1 });
    const [first] = entries([haggai], [], 'Hag', 1);
    expect(first).toMatchObject({ nextInDay: { bookId: 'Hag', chapter: 2 } });
    const [last] = entries([haggai], [], 'Hag', 2);
    expect(last).toMatchObject({ nextInDay: null });
  });

  it('follows the plan into another book when the day mixes books', () => {
    const chronological = plan({ scope: { kind: 'chronological' }, days: 365 });
    const done = [1, 2, 3].map((day) => row('p1', day));
    expect(entries([chronological], done, 'Gen', 11)).toMatchObject([
      { day: 4, nextInDay: { bookId: 'Job', chapter: 1 } },
    ]);
  });

  it('offers a day picked out of order on its own chapters until it is complete', () => {
    const at = (chapter: number, dayRows: ReadingPlanDay[] = []) =>
      chapterPlanEntries({
        plans: [plan()], dayRows, book: 'John', chapter, picked: { planId: 'p1', day: 8 },
      });
    expect(at(8)).toMatchObject([{ day: 8, nextInDay: null }]);
    expect(at(1)).toMatchObject([{ day: 1 }]);
    expect(at(9)).toEqual([]);
    expect(at(8, [row('p1', 8)])).toEqual([]);
  });

  it('has nothing for a day already complete', () => {
    expect(entries([plan()], [row('p1', 1)], 'John', 1)).toEqual([]);
  });

  it('lists two plans in list order, newest first', () => {
    const older = plan({ id: 'old', createdAt: new Date(1000) });
    const newer = plan({ id: 'new', createdAt: new Date(2000), days: 7 });
    const result = entries([older, newer], [], 'John', 1);
    expect(result.map((e) => e.planId)).toEqual(['new', 'old']);
  });

  it('skips a finished plan', () => {
    const haggai = plan({ scope: { kind: 'book', bookId: 'Hag' }, days: 1 });
    expect(entries([haggai], [row('p1', 1)], 'Hag', 1)).toEqual([]);
  });

  it('skips an unsupported plan', () => {
    expect(entries([plan({ scheduleVersion: 2 })], [], 'John', 1)).toEqual([]);
    expect(entries([plan({ scope: { kind: 'book', bookId: 'Nope' } })], [], 'John', 1)).toEqual([]);
  });
});
