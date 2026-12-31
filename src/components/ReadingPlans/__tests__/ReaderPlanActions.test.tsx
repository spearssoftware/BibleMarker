/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';

const db = vi.hoisted(() => ({
  getAllReadingPlans: vi.fn(async (): Promise<unknown[]> => []),
  getAllReadingPlanChapters: vi.fn(async (): Promise<unknown[]> => []),
  saveReadingPlanChapter: vi.fn(async (_row: unknown) => 'id'),
  deleteReadingPlanChapter: vi.fn(async (_id: string) => {}),
  getAllReadingPlanDays: vi.fn(async (): Promise<unknown[]> => []),
  saveReadingPlan: vi.fn(async (_plan: unknown) => 'id'),
  saveReadingPlanDay: vi.fn(async (_row: unknown) => 'id'),
  deleteReadingPlanDay: vi.fn(async (_id: string) => {}),
  deleteReadingPlan: vi.fn(async (_id: string) => {}),
}));
vi.mock('@/lib/database', () => db);
vi.mock('@/lib/telemetry', () => ({ track: vi.fn() }));

import type { ReadingPlan } from '@/types';
import { ReaderPlanEndActions } from '../ReaderPlanEndActions';
import { useReaderPlans } from '@/hooks/useReaderPlans';
import { useAppModeStore } from '@/stores/appModeStore';
import { usePlanPageStore } from '@/stores/planPageStore';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import { useBibleStore } from '@/stores/bibleStore';
import { useToastStore } from '@/stores/toastStore';
import { todayLocal } from '@/lib/readingPlans';

const makePlan = (overrides: Partial<ReadingPlan> = {}): ReadingPlan => ({
  id: 'p1',
  scope: { kind: 'book', bookId: 'John' },
  days: 21,
  startDate: todayLocal(),
  scheduleVersion: 1,
  createdAt: new Date(1000),
  updatedAt: new Date(1000),
  ...overrides,
});

/** The pieces MultiTranslationView mounts, driven by the open chapter like the reader is. */
function Harness() {
  const book = useBibleStore((s) => s.currentBook);
  const chapter = useBibleStore((s) => s.currentChapter);
  const { entries, complete, pending } = useReaderPlans(book, chapter);
  return (
    <ReaderPlanEndActions entries={entries} onComplete={complete} pending={pending} />
  );
}

const setPlans = (...plans: ReadingPlan[]) =>
  useReadingPlanStore.setState({ plans, dayRows: [], chapterRows: [], loaded: true });

beforeEach(() => {
  vi.clearAllMocks();
  useAppModeStore.setState({ mode: 'plan' });
  usePlanPageStore.setState({ open: false });
  useBibleStore.setState({ currentBook: 'John', currentChapter: 1 });
  useToastStore.setState({ toasts: [] });
});
afterEach(cleanup);

describe('reader plan end actions', () => {
  it('completes the day from the end of the chapter and returns to the plan page', async () => {
    setPlans(makePlan());
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark day 1 complete' }));

    await waitFor(() => expect(usePlanPageStore.getState().open).toBe(true));
    expect(screen.queryByRole('button')).toBeNull();
    expect(db.saveReadingPlanDay).toHaveBeenCalledTimes(1);
  });

  it('moves focus to the plan that is left when the first of two is completed', async () => {
    setPlans(
      makePlan({ id: 'old', createdAt: new Date(1000) }),
      makePlan({ id: 'new', days: 20, createdAt: new Date(2000) })
    );
    render(<Harness />);
    const [first] = screen.getAllByRole('button', { name: 'Mark day 1 complete' });
    first.focus();
    fireEvent.click(first);

    await waitFor(() => expect(screen.getAllByRole('button')).toHaveLength(1));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Mark day 1 complete' }));
    expect(usePlanPageStore.getState().open).toBe(false);
  });

  it('stacks two plans on the same chapter in list order, each under its name', () => {
    setPlans(
      makePlan({ id: 'old', createdAt: new Date(1000) }),
      makePlan({ id: 'new', days: 7, createdAt: new Date(2000) })
    );
    render(<Harness />);
    expect(screen.getAllByRole('region').map((el) => el.textContent)).toEqual([
      'John in 7 daysContinue to John 2',
      'John in 21 daysMark day 1 complete',
    ]);
  });

  it('ticks the chapter when continuing to the next one of the day', async () => {
    setPlans(makePlan({ scope: { kind: 'book', bookId: 'Hag' }, days: 1 }));
    useBibleStore.setState({ currentBook: 'Hag', currentChapter: 1 });
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Haggai 2' }));

    expect(useBibleStore.getState().currentChapter).toBe(2);
    await waitFor(() => expect(useReadingPlanStore.getState().chapterRows.map((r) => r.id)).toEqual(['p1:Hag:1']));
    expect(screen.getByRole('button', { name: 'Mark day 1 complete' })).toBeTruthy();
    expect(db.saveReadingPlanDay).not.toHaveBeenCalled();
  });

  it('offers to complete the day on an earlier chapter when the later ones are read', () => {
    setPlans(makePlan({ scope: { kind: 'book', bookId: 'Hag' }, days: 1 }));
    useReadingPlanStore.setState({
      chapterRows: [{ id: 'p1:Hag:2', planId: 'p1', bookId: 'Hag', chapter: 2, completedAt: new Date(0), updatedAt: new Date(0) }],
    });
    useBibleStore.setState({ currentBook: 'Hag', currentChapter: 1 });
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Mark day 1 complete' })).toBeTruthy();
  });

  it('offers "Continue to" when the day has a later chapter, and opens it', () => {
    setPlans(makePlan({ scope: { kind: 'book', bookId: 'Hag' }, days: 1 }));
    useBibleStore.setState({ currentBook: 'Hag', currentChapter: 1 });
    render(<Harness />);

    expect(screen.queryByRole('button', { name: /Mark day/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Haggai 2' }));
    expect(useBibleStore.getState().currentBook).toBe('Hag');
    expect(useBibleStore.getState().currentChapter).toBe(2);
  });

  it('shows nothing on a chapter no plan is on', () => {
    setPlans(makePlan());
    useBibleStore.setState({ currentBook: 'Gen', currentChapter: 1 });
    const { container } = render(<Harness />);

    expect(container.textContent).toBe('');
  });

  it('shows the save toast and keeps the button when marking fails', async () => {
    setPlans(makePlan());
    db.saveReadingPlanDay.mockRejectedValueOnce(new Error('disk full'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark day 1 complete' }));

    await waitFor(() =>
      expect(useToastStore.getState().toasts.map((t) => t.message)).toEqual([
        "Couldn't save your reading plan. Try again.",
      ])
    );
    expect(screen.getByRole('button', { name: 'Mark day 1 complete' })).toBeTruthy();
    expect(usePlanPageStore.getState().open).toBe(false);
  });

  it('carries neither data-verse nor the grid class', () => {
    setPlans(makePlan());
    const { container } = render(<Harness />);
    expect(container.querySelector('[data-verse]')).toBeNull();
    expect(container.querySelector('.grid')).toBeNull();
  });
});
