/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';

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
const track = vi.hoisted(() => vi.fn());
vi.mock('@/lib/telemetry', () => ({ track }));

import type { ReadingPlan, ReadingPlanDay } from '@/types';
import { PlanDetail } from '../PlanDetail';
import { SAVE_ERROR } from '../planActions';
import { ConfirmDialogHost } from '@/components/shared';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import { useBibleStore } from '@/stores/bibleStore';
import { usePlanPageStore } from '@/stores/planPageStore';
import { useToastStore } from '@/stores/toastStore';

const plan: ReadingPlan = {
  id: 'p1',
  scope: { kind: 'book', bookId: 'John' },
  days: 21,
  startDate: '2026-11-10',
  scheduleVersion: 1,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

const dayRow = (day: number): ReadingPlanDay => ({
  id: `p1:${day}`,
  planId: 'p1',
  day,
  completedAt: new Date(0),
  updatedAt: new Date(0),
});

const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

const days = () => within(screen.getByRole('list', { name: 'Days' })).getAllByRole('button');
const dayButton = (day: number) => days()[day - 1];

function renderDetail(onBack = vi.fn(), initialDay?: number) {
  render(
    <>
      <PlanDetail planId="p1" initialDay={initialDay} onBack={onBack} />
      <ConfirmDialogHost />
    </>
  );
  return { onBack };
}

beforeEach(() => {
  vi.clearAllMocks();
  usePlanPageStore.setState({ open: true });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 13, 12));
  useReadingPlanStore.setState({ plans: [plan], dayRows: [], chapterRows: [], loaded: true, pickedDay: null });
  useBibleStore.setState({ currentBook: 'Gen', currentChapter: 1 });
  useToastStore.setState({ toasts: [] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('PlanDetail', () => {
  it('shows every day with its date and opens on the first incomplete one', () => {
    useReadingPlanStore.setState({ dayRows: [dayRow(1), dayRow(3)] });
    renderDetail();
    expect(days()).toHaveLength(21);
    expect(dayButton(1).getAttribute('aria-label')).toBe('Day 1, Nov 10, complete');
    expect(dayButton(4).getAttribute('aria-label')).toBe('Day 4, Today');
    expect(dayButton(2).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('list', { name: 'Day 2 chapters' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'John 2' })).toBeTruthy();
  });

  it('opens a finished plan on its last day', () => {
    useReadingPlanStore.setState({ dayRows: Array.from({ length: 21 }, (_, i) => dayRow(i + 1)) });
    renderDetail();
    expect(screen.getByRole('list', { name: 'Day 21 chapters' })).toBeTruthy();
  });

  it('opens on the day asked for', () => {
    renderDetail(vi.fn(), 6);
    expect(screen.getByRole('list', { name: 'Day 6 chapters' })).toBeTruthy();
  });

  it('starts the picked day and remembers it for the reader', () => {
    renderDetail();
    fireEvent.click(dayButton(8));
    expect(screen.getByRole('list', { name: 'Day 8 chapters' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    expect(useBibleStore.getState()).toMatchObject({ currentBook: 'John', currentChapter: 8 });
    expect(useReadingPlanStore.getState().pickedDay).toEqual({ planId: 'p1', day: 8 });
    expect(usePlanPageStore.getState().open).toBe(false);
  });

  it('shows how far behind the plan is and shifts the dates', async () => {
    renderDetail();
    expect(screen.getByText('3 days behind')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Shift my dates' }));
    await waitFor(() => expect(screen.queryByText('3 days behind')).toBeNull());
    expect(dayButton(1).getAttribute('aria-label')).toBe('Day 1, Today');
  });

  it('checks and unchecks a day', async () => {
    renderDetail();
    fireEvent.click(dayButton(2));
    expect(box('Day 2 complete').checked).toBe(false);

    fireEvent.click(box('Day 2 complete'));
    await waitFor(() => expect(box('Day 2 complete').checked).toBe(true));
    expect(db.saveReadingPlanDay).toHaveBeenCalledTimes(1);
    expect(useReadingPlanStore.getState().dayRows.map((r) => r.id)).toEqual(['p1:2']);

    fireEvent.click(box('Day 2 complete'));
    await waitFor(() => expect(box('Day 2 complete').checked).toBe(false));
    expect(db.deleteReadingPlanDay).toHaveBeenCalledWith('p1:2');
  });

  it('writes and counts a day once when the box is tapped twice', async () => {
    renderDetail();
    fireEvent.click(dayButton(2));
    fireEvent.click(box('Day 2 complete'));
    fireEvent.click(box('Day 2 complete'));
    await waitFor(() => expect(box('Day 2 complete').checked).toBe(true));
    expect(db.saveReadingPlanDay).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('leaves the box as it was and shows the toast when saving fails', async () => {
    db.saveReadingPlanDay.mockRejectedValueOnce(new Error('disk full'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderDetail();
    fireEvent.click(dayButton(2));

    fireEvent.click(box('Day 2 complete'));

    await waitFor(() =>
      expect(useToastStore.getState().toasts.map((t) => t.message)).toEqual([SAVE_ERROR])
    );
    expect(box('Day 2 complete').checked).toBe(false);
  });

  it('opens a single chapter of the day', () => {
    useReadingPlanStore.setState({ plans: [{ ...plan, days: 7 }] });
    renderDetail();
    fireEvent.click(screen.getByRole('button', { name: 'John 2' }));
    expect(useBibleStore.getState()).toMatchObject({ currentBook: 'John', currentChapter: 2 });
    expect(usePlanPageStore.getState().open).toBe(false);
  });

  it('centers the first incomplete day in the row of days', () => {
    useReadingPlanStore.setState({ dayRows: [dayRow(1), dayRow(2), dayRow(3)] });
    const offsetLeft = vi
      .spyOn(HTMLElement.prototype, 'offsetLeft', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return Number(this.dataset.day ?? 0) * 100;
      });
    renderDetail();
    expect(screen.getByRole('list', { name: 'Days' }).scrollLeft).toBe(400);
    offsetLeft.mockRestore();
  });

  it('ticks chapters one by one, completing the day with the last, and resumes at the first unread', async () => {
    useReadingPlanStore.setState({ plans: [{ ...plan, scope: { kind: 'book', bookId: 'Hag' }, days: 1 }] });
    renderDetail();

    fireEvent.click(box('Haggai 1 read'));
    await waitFor(() => expect(box('Haggai 1 read').checked).toBe(true));
    expect(box('Day 1 complete').checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    expect(useBibleStore.getState()).toMatchObject({ currentBook: 'Hag', currentChapter: 2 });

    fireEvent.click(box('Haggai 2 read'));
    await waitFor(() => expect(box('Day 1 complete').checked).toBe(true));
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('plan_day_completed');
    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    expect(useBibleStore.getState().currentChapter).toBe(1);

    fireEvent.click(box('Haggai 1 read'));
    await waitFor(() => expect(box('Day 1 complete').checked).toBe(false));
    expect(box('Haggai 2 read').checked).toBe(true);
  });

  it('deletes the plan after Delete and goes back', async () => {
    const { onBack } = renderDetail();
    fireEvent.click(screen.getByRole('button', { name: 'Delete plan' }));
    expect(await screen.findByText('Delete this plan?')).toBeTruthy();
    expect(screen.getByText('Your marks and notes in the text are not affected.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(onBack).toHaveBeenCalled());
    expect(db.deleteReadingPlan).toHaveBeenCalledWith('p1');
    expect(useReadingPlanStore.getState().plans).toEqual([]);
  });

  it('keeps the plan on Cancel', async () => {
    const { onBack } = renderDetail();
    fireEvent.click(screen.getByRole('button', { name: 'Delete plan' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByText('Delete this plan?')).toBeNull());
    expect(onBack).not.toHaveBeenCalled();
    expect(db.deleteReadingPlan).not.toHaveBeenCalled();
    expect(useReadingPlanStore.getState().plans).toHaveLength(1);
  });

  it('goes back when the plan is gone', () => {
    useReadingPlanStore.setState({ plans: [] });
    const { onBack } = renderDetail();
    expect(onBack).toHaveBeenCalled();
  });
});
