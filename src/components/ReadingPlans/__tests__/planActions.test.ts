import { describe, it, expect, vi, beforeEach } from 'vitest';

const track = vi.hoisted(() => vi.fn());
vi.mock('@/lib/telemetry', () => ({ track }));
const offerReviewSoon = vi.hoisted(() => vi.fn());
vi.mock('@/lib/reviewPrompt', () => ({ offerReviewSoon }));

const store = vi.hoisted(() => ({
  createPlan: vi.fn(async () => ({})),
  completeDay: vi.fn(async () => true),
  uncompleteDay: vi.fn(async () => true),
  setChapterRead: vi.fn(async () => true),
}));
vi.mock('@/stores/readingPlanStore', () => ({
  useReadingPlanStore: { getState: () => store },
}));

const toastError = vi.hoisted(() => vi.fn());
vi.mock('@/stores/toastStore', () => ({ toast: { error: toastError } }));

import { markDayComplete, setChapterRead, startPlan, unmarkDay } from '../planActions';

describe('planActions telemetry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('counts a started plan after the save succeeds', async () => {
    expect(await startPlan({ kind: 'bible' }, 365)).toBe(true);
    expect(track).toHaveBeenCalledExactlyOnceWith('plan_started');
  });

  it('does not count a plan that failed to save', async () => {
    store.createPlan.mockRejectedValueOnce(new Error('disk full'));
    expect(await startPlan({ kind: 'bible' }, 365)).toBe(false);
    expect(track).not.toHaveBeenCalled();
  });

  it('counts a completed day after the save succeeds', async () => {
    expect(await markDayComplete('p1', 1)).toBe(true);
    expect(track).toHaveBeenCalledExactlyOnceWith('plan_day_completed');
  });

  it('does not count a day that was already complete', async () => {
    store.completeDay.mockResolvedValueOnce(false);
    expect(await markDayComplete('p1', 1)).toBe(true);
    expect(track).not.toHaveBeenCalled();
  });

  it('does not count a day that failed to save', async () => {
    store.completeDay.mockRejectedValueOnce(new Error('disk full'));
    expect(await markDayComplete('p1', 1)).toBe(false);
    expect(track).not.toHaveBeenCalled();
  });

  it('never counts unmarking a day', async () => {
    await unmarkDay('p1', 1);
    expect(track).not.toHaveBeenCalled();
  });
});

describe('planActions review prompt', () => {
  const ref = { bookId: 'John', chapter: 3 };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('offers a review when a day is finished, directly or by its last chapter', async () => {
    await markDayComplete('p1', 1);
    expect(offerReviewSoon).toHaveBeenCalledTimes(1);
    await setChapterRead('p1', 2, ref, true);
    expect(offerReviewSoon).toHaveBeenCalledTimes(2);
  });

  it('does not offer one when no day was finished', async () => {
    store.setChapterRead.mockResolvedValueOnce(false);
    await setChapterRead('p1', 1, ref, true);
    store.completeDay.mockResolvedValueOnce(false);
    await markDayComplete('p1', 1);
    store.completeDay.mockRejectedValueOnce(new Error('disk full'));
    await markDayComplete('p1', 1);
    await startPlan({ kind: 'bible' }, 365);
    await unmarkDay('p1', 1);
    expect(offerReviewSoon).not.toHaveBeenCalled();
  });
});
