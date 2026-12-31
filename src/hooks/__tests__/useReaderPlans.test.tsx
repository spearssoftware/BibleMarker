/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const markDayComplete = vi.hoisted(() => vi.fn());
vi.mock('@/components/ReadingPlans/planActions', () => ({ markDayComplete }));

import { useReaderPlans } from '../useReaderPlans';
import { useBibleStore } from '@/stores/bibleStore';
import { useAppModeStore } from '@/stores/appModeStore';
import { usePlanPageStore } from '@/stores/planPageStore';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import { todayLocal } from '@/lib/readingPlans';
import type { ReadingPlan, ReadingPlanDay } from '@/types';

const john: ReadingPlan = {
  id: 'p1',
  scope: { kind: 'book', bookId: 'John' },
  days: 21,
  startDate: todayLocal(),
  scheduleVersion: 1,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

const row: ReadingPlanDay = {
  id: 'p1:1',
  planId: 'p1',
  day: 1,
  completedAt: new Date(0),
  updatedAt: new Date(0),
};

/** Reading the store like the app does: a successful mark adds the day row. */
function markSucceeds() {
  markDayComplete.mockImplementation(async (planId: string) => {
    useReadingPlanStore.setState((s) => ({ dayRows: [...s.dayRows, { ...row, id: `${planId}:1`, planId }] }));
    return true;
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  useAppModeStore.setState({ mode: 'plan' });
  usePlanPageStore.setState({ open: false });
  useBibleStore.setState({ currentBook: 'John', currentChapter: 1 });
  useReadingPlanStore.setState({ plans: [john], dayRows: [], loaded: true });
});

describe('useReaderPlans', () => {
  it('reports the plan whose current day contains the chapter', () => {
    const { result } = renderHook(() => useReaderPlans('John', 1));
    expect(result.current.entries).toMatchObject([{ planId: 'p1', day: 1 }]);
  });

  it.each(['read', 'study'] as const)('reports nothing in %s', (mode) => {
    useAppModeStore.setState({ mode });
    const { result } = renderHook(() => useReaderPlans('John', 1));
    expect(result.current.entries).toEqual([]);
  });

  it('returns to the plan page after a successful mark', async () => {
    markSucceeds();
    const { result } = renderHook(() => useReaderPlans('John', 1));
    await act(async () => { await result.current.complete('p1', 1); });
    expect(markDayComplete).toHaveBeenCalledWith('p1', 1);
    expect(result.current.entries).toEqual([]);
    expect(usePlanPageStore.getState().open).toBe(true);
  });

  it('stays while another plan has the chapter to finish', async () => {
    useReadingPlanStore.setState((s) => ({ plans: [...s.plans, { ...s.plans[0], id: 'p2' }] }));
    markSucceeds();
    const { result } = renderHook(() => useReaderPlans('John', 1));
    await act(async () => { await result.current.complete('p1', 1); });
    expect(usePlanPageStore.getState().open).toBe(false);
    await act(async () => { await result.current.complete('p2', 1); });
    expect(usePlanPageStore.getState().open).toBe(true);
  });

  it('leaves a reader who has switched to Read alone', async () => {
    markSucceeds();
    const { result } = renderHook(() => useReaderPlans('John', 1));
    let done: Promise<void> = Promise.resolve();
    act(() => { done = result.current.complete('p1', 1); useAppModeStore.setState({ mode: 'read' }); });
    await act(async () => { await done; });
    expect(usePlanPageStore.getState().open).toBe(false);
  });

  it('stays on the chapter after a failed mark', async () => {
    markDayComplete.mockResolvedValue(false);
    const { result } = renderHook(() => useReaderPlans('John', 1));
    await act(async () => { await result.current.complete('p1', 1); });
    expect(result.current.entries).toHaveLength(1);
    expect(usePlanPageStore.getState().open).toBe(false);
  });

  it('marks the plan pending while saving', async () => {
    let finish: (ok: boolean) => void = () => {};
    markDayComplete.mockReturnValue(new Promise<boolean>((resolve) => { finish = resolve; }));
    const { result } = renderHook(() => useReaderPlans('John', 1));
    let done: Promise<void> = Promise.resolve();
    act(() => { done = result.current.complete('p1', 1); });
    expect(result.current.pending.has('p1')).toBe(true);
    await act(async () => { finish(false); await done; });
    expect(result.current.pending.has('p1')).toBe(false);
  });

  it('leaves a reader who has moved on where they are', async () => {
    let finish: (ok: boolean) => void = () => {};
    markDayComplete.mockReturnValue(new Promise<boolean>((resolve) => { finish = resolve; }));
    const { result } = renderHook(() => useReaderPlans('John', 1));
    let done: Promise<void> = Promise.resolve();
    act(() => { done = result.current.complete('p1', 1); });
    act(() => useBibleStore.setState({ currentBook: 'John', currentChapter: 2 }));
    await act(async () => { finish(true); await done; });
    expect(usePlanPageStore.getState().open).toBe(false);
  });
});
