/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';

const db = vi.hoisted(() => {
  const plans = new Map<string, unknown>();
  const days = new Map<string, unknown>();
  return {
    plans,
    days,
    getAllReadingPlans: vi.fn(async () => [...plans.values()]),
    getAllReadingPlanChapters: vi.fn(async () => []),
    saveReadingPlanChapter: vi.fn(async () => 'id'),
    deleteReadingPlanChapter: vi.fn(async () => {}),
    getAllReadingPlanDays: vi.fn(async () => [...days.values()]),
    saveReadingPlan: vi.fn(async (plan: { id: string }) => {
      plans.set(plan.id, plan);
      return plan.id;
    }),
    saveReadingPlanDay: vi.fn(async (row: { id: string }) => {
      days.set(row.id, row);
      return row.id;
    }),
    deleteReadingPlanDay: vi.fn(async (id: string) => {
      days.delete(id);
    }),
    deleteReadingPlan: vi.fn(async (id: string) => {
      plans.delete(id);
      for (const [key, row] of days) if ((row as { planId: string }).planId === id) days.delete(key);
    }),
  };
});
vi.mock('@/lib/database', () => db);

import type { ReadingPlan } from '@/types';
import { PlanPage } from '../PlanPage';
import { usePlanPageStore } from '@/stores/planPageStore';
import { ConfirmDialogHost } from '@/components/shared';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import { useBibleStore } from '@/stores/bibleStore';
import { addDays, todayLocal } from '@/lib/readingPlans';

const makePlan = (id: string, overrides: Partial<ReadingPlan> = {}): ReadingPlan => ({
  id,
  scope: { kind: 'book', bookId: 'John' },
  days: 21,
  startDate: todayLocal(),
  scheduleVersion: 1,
  createdAt: new Date(1000),
  updatedAt: new Date(1000),
  ...overrides,
});

const page = () => (
  <>
    <PlanPage />
    <ConfirmDialogHost />
  </>
);

async function mountPage() {
  const view = render(page());
  await act(async () => {});
  return view;
}

const heading = () => screen.getByRole('heading', { level: 2 }).textContent;
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const done = (planId: string, day: number) =>
  db.days.set(`${planId}:${day}`, { id: `${planId}:${day}`, planId, day, completedAt: new Date(), updatedAt: new Date() });

beforeEach(() => {
  vi.clearAllMocks();
  usePlanPageStore.setState({ open: true });
  db.plans.clear();
  db.days.clear();
  useReadingPlanStore.setState({ plans: [], dayRows: [], loaded: false });
  useBibleStore.setState({ currentBook: 'Gen', currentChapter: 1 });
});
afterEach(cleanup);

describe('PlanPage', () => {
  it('offers to start a plan when there is none', async () => {
    await mountPage();
    expect(heading()).toBe('Start a reading plan');
    expect(document.activeElement?.textContent).toBe('Start a reading plan');
  });

  it('renders nothing before the plans have loaded', () => {
    render(page());
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('shows an error with Try again when loading fails, and recovers', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    db.getAllReadingPlans.mockRejectedValueOnce(new Error('db locked'));
    await mountPage();
    expect(screen.getByRole('alert').textContent).toBe("Couldn't load your reading plans.");
    click('Try again');
    await act(async () => {});
    expect(heading()).toBe('Start a reading plan');
  });

  it('starts a suggested plan and shows its first day', async () => {
    await mountPage();
    click(/^John/);
    expect((screen.getByLabelText('Book') as HTMLSelectElement).value).toBe('John');
    expect((screen.getByLabelText('How many days') as HTMLInputElement).value).toBe('21');
    click('Start plan');
    expect(await screen.findByText('John in 21 days · Day 1')).toBeTruthy();
    expect(heading()).toBe("Today's reading");
  });

  it('starts the suggested chronological plan', async () => {
    await mountPage();
    click(/^Chronological Bible/);
    click('Start plan');
    expect(await screen.findByText('Chronological Bible in 365 days · Day 1')).toBeTruthy();
  });

  it('starts a plan of the reader\'s own, checking the number of days', async () => {
    await mountPage();
    click('Choose my own');
    fireEvent.click(screen.getByRole('radio', { name: 'One book' }));
    fireEvent.change(screen.getByLabelText('Book'), { target: { value: 'John' } });
    fireEvent.change(screen.getByLabelText('How many days'), { target: { value: '30' } });
    expect((screen.getByRole('button', { name: 'Start plan' }) as HTMLButtonElement).disabled).toBe(true);
    click('Cancel');
    expect(heading()).toBe('Start a reading plan');
  });

  it("shows today's chapters and leaves for the first one", async () => {
    db.plans.set('p1', makePlan('p1', { days: 7 }));
    await mountPage();
    expect(heading()).toBe("Today's reading");
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    click('Start reading');
    expect(useBibleStore.getState()).toMatchObject({ currentBook: 'John', currentChapter: 1 });
    expect(usePlanPageStore.getState().open).toBe(false);
  });

  it('turns to "Done for today" when the last chapter is ticked, with what comes tomorrow', async () => {
    db.plans.set('p1', makePlan('p1'));
    await mountPage();
    fireEvent.click(screen.getByRole('checkbox', { name: 'John 1 read' }));
    await waitFor(() => expect(heading()).toBe('Done for today'));
    expect(document.activeElement?.textContent).toBe('Done for today');
    expect(screen.getByText('John in 21 days · Day 1')).toBeTruthy();
    expect(screen.getByText('Tomorrow')).toBeTruthy();
    expect(screen.getByText('John 2')).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    click('Read ahead');
    expect(useBibleStore.getState()).toMatchObject({ currentBook: 'John', currentChapter: 2 });
  });

  it('goes straight to the next day while behind, and Shift my dates clears it', async () => {
    db.plans.set('p1', makePlan('p1', { startDate: addDays(todayLocal(), -3) }));
    done('p1', 1);
    await mountPage();
    expect(heading()).toBe("Today's reading");
    expect(screen.getByRole('checkbox', { name: 'John 2 read' })).toBeTruthy();
    expect(screen.getByText('2 days behind')).toBeTruthy();
    click('Shift my dates');
    await waitFor(() => expect(screen.queryByText(/behind/)).toBeNull());
    expect(db.saveReadingPlanDay).not.toHaveBeenCalled();
  });

  it('puts a plan with a reading due before one that is done for today', async () => {
    db.plans.set('new', makePlan('new', { createdAt: new Date(3000), days: 14 }));
    db.plans.set('old', makePlan('old', { createdAt: new Date(1000) }));
    done('new', 1);
    await mountPage();
    expect(heading()).toBe("Today's reading");
    expect(screen.getAllByRole('region').map((el) => el.getAttribute('aria-label'))).toEqual(['John in 21 days', 'John in 14 days']);
  });

  it('labels no day "Today" once the dates have run out', async () => {
    db.plans.set('p1', makePlan('p1', { startDate: addDays(todayLocal(), -60) }));
    for (let day = 1; day < 20; day++) done('p1', day);
    await mountPage();
    expect(screen.getByRole('button', { name: 'Day 21' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /, today/ })).toBeNull();
  });

  it('leaves focus with a reader who is typing elsewhere', async () => {
    db.plans.set('p1', makePlan('p1'));
    await mountPage();
    const field = document.body.appendChild(document.createElement('input'));
    field.focus();
    await act(async () => { await useReadingPlanStore.getState().completeDay('p1', 1); });
    expect(heading()).toBe('Done for today');
    expect(document.activeElement).toBe(field);
    field.remove();
  });

  it('says when the only plan is finished and offers a new one', async () => {
    db.plans.set('p1', makePlan('p1', { days: 1, scope: { kind: 'book', bookId: 'Obad' } }));
    done('p1', 1);
    await mountPage();
    expect(heading()).toBe('Plan finished');
    expect(screen.getByText('You finished Obadiah in 1 day.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New plan' })).toBeTruthy();
  });

  it('says so when every plan needs a newer version', async () => {
    db.plans.set('p1', makePlan('p1', { scheduleVersion: 2 }));
    await mountPage();
    expect(screen.getByText('Your plans need a newer version of BibleMarker.')).toBeTruthy();
    click('My plans');
    expect(screen.getByRole('button', { name: 'Delete plan' })).toBeTruthy();
  });

  it('opens a day from the row and comes back', async () => {
    db.plans.set('p1', makePlan('p1'));
    await mountPage();
    click('Day 3');
    expect(screen.getByRole('list', { name: 'Day 3 chapters' })).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('John in 21 days');
    click('Back');
    expect(heading()).toBe("Today's reading");
  });

  it('lists unfinished plans first, newest first within each group', async () => {
    db.plans.set('old', makePlan('old', { createdAt: new Date(1000) }));
    db.plans.set('new', makePlan('new', { createdAt: new Date(3000), days: 14 }));
    db.plans.set('done', makePlan('done', { createdAt: new Date(5000), days: 1, scope: { kind: 'book', bookId: 'Obad' } }));
    done('done', 1);
    await mountPage();
    click('My plans');
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'John in 14 days', 'John in 21 days', 'Obadiah in 1 day',
    ]);
  });

  it('keeps a checked day after the page is left and reopened, and unchecking removes it', async () => {
    db.plans.set('p1', makePlan('p1'));
    const first = await mountPage();
    click('Day 2');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Day 2 complete' }));
    await waitFor(() => expect(db.days.has('p1:2')).toBe(true));
    first.unmount();

    useReadingPlanStore.setState({ plans: [], dayRows: [], loaded: false });
    await mountPage();
    click('Day 2, complete');
    const box = screen.getByRole('checkbox', { name: 'Day 2 complete' }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    await waitFor(() => expect(box.checked).toBe(false));
    expect(db.days.has('p1:2')).toBe(false);
  });

  it('deletes a plan after Delete and keeps it on Cancel', async () => {
    db.plans.set('p1', makePlan('p1'));
    await mountPage();
    click('See all days');
    click('Delete plan');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('Delete this plan?')).toBeNull());
    expect(db.plans.has('p1')).toBe(true);

    click('Delete plan');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(heading()).toBe('Start a reading plan'));
    expect(db.plans.has('p1')).toBe(false);
  });
});
