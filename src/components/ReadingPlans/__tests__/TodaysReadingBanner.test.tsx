/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, cleanup, fireEvent } from '@testing-library/react';

vi.mock('@/lib/database', () => ({
  getAllReadingPlans: vi.fn(async () => []),
  getAllReadingPlanChapters: vi.fn(async (): Promise<unknown[]> => []),
  saveReadingPlanChapter: vi.fn(async (_row: unknown) => 'id'),
  deleteReadingPlanChapter: vi.fn(async (_id: string) => {}),
  getAllReadingPlanDays: vi.fn(async () => []),
  saveReadingPlan: vi.fn(async () => 'id'),
  saveReadingPlanDay: vi.fn(async () => 'id'),
  deleteReadingPlanDay: vi.fn(async () => {}),
  deleteReadingPlan: vi.fn(async () => {}),
}));

import type { ReadingPlan, ReadingPlanDay } from '@/types';
import { TodaysReadingBanner } from '../TodaysReadingBanner';
import { useTodaysReadingPrompt } from '@/hooks/useTodaysReadingPrompt';
import { useBibleStore } from '@/stores/bibleStore';
import { useChromeStore } from '@/stores/chromeStore';
import { usePanelStore } from '@/stores/panelStore';
import { useReadingPlanStore } from '@/stores/readingPlanStore';

const TODAY = '2026-11-13';

const makePlan = (overrides: Partial<ReadingPlan> = {}): ReadingPlan => ({
  id: 'p1',
  scope: { kind: 'book', bookId: 'John' },
  days: 21,
  startDate: TODAY,
  scheduleVersion: 1,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...overrides,
});

const dayRow = (planId: string, day: number, completedAt: Date): ReadingPlanDay => ({
  id: `${planId}:${day}`,
  planId,
  day,
  completedAt,
  updatedAt: completedAt,
});

function Harness({ enabled = true }: { enabled?: boolean }) {
  const prompt = useTodaysReadingPrompt(enabled);
  return prompt && <TodaysReadingBanner {...prompt} />;
}

const prompt = () => screen.queryByRole('region', { name: "Today's reading" });
const next = () => screen.queryByRole('region', { name: 'Next' });
const setPlans = (plans: ReadingPlan[], dayRows: ReadingPlanDay[] = []) =>
  useReadingPlanStore.setState({ plans, dayRows, loaded: true, promptDismissedOn: null, promptEnabled: true, pickedDay: null });

describe("today's reading prompt", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date(2026, 10, 13, 12, 0, 0));
    useBibleStore.setState({ currentBook: 'Gen', currentChapter: 1 });
    usePanelStore.setState({ activePanel: null, isCollapsed: false });
    useChromeStore.setState({ scrollHidden: false, holds: {} });
    setPlans([makePlan()]);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('offers the reading and opens its first chapter, then steps aside', () => {
    render(<Harness />);
    expect(prompt()?.textContent).toContain("Today's reading: John 1");
    expect(prompt()?.textContent).toContain('John in 21 days · Day 1');
    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
    expect(useBibleStore.getState()).toMatchObject({ currentBook: 'John', currentChapter: 1 });
    expect(prompt()).toBeNull();
  });

  it('shows nothing without plans, when disabled, or with the plans panel open', () => {
    const { rerender } = render(<Harness enabled={false} />);
    expect(prompt()).toBeNull();
    rerender(<Harness />);
    expect(prompt()).not.toBeNull();
    act(() => usePanelStore.setState({ activePanel: 'plans' }));
    expect(prompt()).toBeNull();
    act(() => { usePanelStore.setState({ activePanel: null }); setPlans([]); });
    expect(prompt()).toBeNull();
  });

  it("shows nothing on any chapter of today's reading", () => {
    setPlans([makePlan({ days: 7 })]);
    useBibleStore.setState({ currentBook: 'John', currentChapter: 2 });
    render(<Harness />);
    expect(prompt()).toBeNull();
  });

  it('stays closed until midnight, then returns and brings the top bar back', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide until tomorrow' }));
    expect(prompt()).toBeNull();
    expect(JSON.parse(localStorage.getItem('reading-plan-store')!).state).toEqual({ promptDismissedOn: TODAY, promptEnabled: true });
    act(() => useChromeStore.setState({ scrollHidden: true }));
    act(() => { vi.advanceTimersByTime(12 * 60 * 60 * 1000 + 1000); });
    expect(prompt()).not.toBeNull();
    expect(useChromeStore.getState().scrollHidden).toBe(false);
  });

  it('asks for nothing when the plan is ahead', () => {
    setPlans([makePlan()], [dayRow('p1', 1, new Date())]);
    render(<Harness />);
    expect(prompt()).toBeNull();
  });

  it('says how far behind the plan is and links to the plans', () => {
    setPlans([makePlan({ startDate: '2026-11-10' })]);
    render(<Harness />);
    expect(prompt()?.textContent).toContain("Today's reading: John 1");
    fireEvent.click(screen.getByRole('button', { name: '3 days behind' }));
    expect(usePanelStore.getState()).toMatchObject({ activePanel: 'plans', plansInitialPlanId: 'p1' });
  });

  it('steps aside on a day picked out of order', () => {
    act(() => useReadingPlanStore.getState().pickDay({ planId: 'p1', day: 8 }));
    useBibleStore.setState({ currentBook: 'John', currentChapter: 8 });
    render(<Harness />);
    expect(prompt()).toBeNull();
    act(() => useBibleStore.setState({ currentChapter: 9 }));
    expect(prompt()).not.toBeNull();
  });

  it('quietly offers to read on after a day is done while still behind', () => {
    const behind = makePlan({ startDate: '2026-11-08' });
    setPlans([behind], [dayRow('p1', 1, new Date())]);
    useBibleStore.setState({ currentBook: 'John', currentChapter: 1 });
    useChromeStore.setState({ scrollHidden: true });
    render(<Harness />);
    // The finished chapter has its own "Read on".
    expect(next()).toBeNull();
    act(() => useBibleStore.setState({ currentBook: 'Gen', currentChapter: 1 }));
    expect(prompt()).toBeNull();
    expect(next()?.textContent).toContain('Next: John 2');
    expect(next()?.textContent).toContain('4 days behind');
    expect(useChromeStore.getState().scrollHidden).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Read on' }));
    expect(useBibleStore.getState()).toMatchObject({ currentBook: 'John', currentChapter: 2 });
    expect(next()).toBeNull();
  });

  it('closes the offer to read on until tomorrow', () => {
    setPlans([makePlan({ startDate: '2026-11-08' })], [dayRow('p1', 1, new Date())]);
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide until tomorrow' }));
    expect(next()).toBeNull();
  });

  it('offers a reading not started today before one to read on with', () => {
    setPlans(
      [makePlan(), makePlan({ id: 'p2', scope: { kind: 'book', bookId: 'Mark' }, days: 16, startDate: '2026-11-08', createdAt: new Date(1000) })],
      [dayRow('p2', 1, new Date())]
    );
    render(<Harness />);
    expect(prompt()?.textContent).toContain('John 1');
    expect(prompt()?.textContent).not.toContain('more today');
  });

  it("still offers today's reading after yesterday's is finished past midnight", () => {
    setPlans([makePlan({ startDate: '2026-11-12' })], [dayRow('p1', 1, new Date(2026, 10, 13, 0, 30))]);
    render(<Harness />);
    expect(prompt()?.textContent).toContain('John 2');
  });

  it('offers the newest plan and links to the rest', () => {
    setPlans([
      makePlan(),
      makePlan({ id: 'p2', scope: { kind: 'book', bookId: 'Mark' }, days: 16, createdAt: new Date(1000) }),
    ]);
    render(<Harness />);
    expect(prompt()?.textContent).toContain("Today's reading: Mark 1");
    fireEvent.click(screen.getByRole('button', { name: '1 more today' }));
    expect(usePanelStore.getState().activePanel).toBe('plans');
  });
});
