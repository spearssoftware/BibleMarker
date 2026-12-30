/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('@/lib/database', () => ({}));

import type { ReadingPlan } from '@/types';
import { ReadingPlansSection } from '../ReadingPlansSection';
import { useTodaysReadingPrompt } from '@/hooks/useTodaysReadingPrompt';
import { addDays, todayLocal } from '@/lib/readingPlans';
import { useBibleStore } from '@/stores/bibleStore';
import { usePanelStore } from '@/stores/panelStore';
import { useReadingPlanStore } from '@/stores/readingPlanStore';

const plan: ReadingPlan = {
  id: 'p1',
  scope: { kind: 'book', bookId: 'John' },
  days: 21,
  startDate: addDays(todayLocal(), -3),
  scheduleVersion: 1,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

function Prompt() {
  return useTodaysReadingPrompt(true) && <p>prompt</p>;
}

beforeEach(() => {
  useBibleStore.setState({ currentBook: 'Gen', currentChapter: 1 });
  usePanelStore.setState({ activePanel: 'settings', isCollapsed: false, plansInitialPlanId: undefined });
  useReadingPlanStore.setState({
    plans: [plan], dayRows: [], chapterRows: [], promptEnabled: true, promptDismissedOn: null,
    loadPlans: vi.fn(async () => {}),
  });
});
afterEach(cleanup);

describe('ReadingPlansSection', () => {
  it('turns the prompt off and on, and keeps the choice on this device', () => {
    render(<><ReadingPlansSection /><Prompt /></>);
    const box = screen.getByRole('switch', { name: "Show today's reading prompt" });
    expect(screen.queryByText('prompt')).not.toBeNull();

    fireEvent.click(box);
    expect(screen.queryByText('prompt')).toBeNull();
    expect(JSON.parse(localStorage.getItem('reading-plan-store')!).state.promptEnabled).toBe(false);

    fireEvent.click(box);
    expect(screen.queryByText('prompt')).not.toBeNull();
  });

  it('opens a plan on its own screen, and the list from the button', () => {
    render(<ReadingPlansSection />);
    fireEvent.click(screen.getByRole('button', { name: /John in 21 days.*Day 1 of 21 · 3 days behind/ }));
    expect(usePanelStore.getState()).toMatchObject({ activePanel: 'plans', plansInitialPlanId: 'p1' });

    fireEvent.click(screen.getByRole('button', { name: 'Manage plans' }));
    expect(usePanelStore.getState().plansInitialPlanId).toBeUndefined();
  });

  it('offers to start a plan when there are none', () => {
    useReadingPlanStore.setState({ plans: [] });
    render(<ReadingPlansSection />);
    expect(screen.getByText('No reading plans yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start a plan' }));
    expect(usePanelStore.getState().activePanel).toBe('plans');
  });
});
