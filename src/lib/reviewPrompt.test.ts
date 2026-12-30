// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn(async (_command: string) => true));
vi.mock('@tauri-apps/api/core', () => ({ invoke }));
const platform = vi.hoisted(() => ({ tauri: true }));
vi.mock('@/lib/platform', () => ({ isTauri: () => platform.tauri }));

import { useReviewPromptStore } from '@/stores/reviewPromptStore';
import { MIN_DAYS_BETWEEN_ASKS, MIN_DAYS_USED, SETTLE_MS, mayAskForReview, offerReviewSoon } from './reviewPrompt';

const TUESDAY = new Date(2027, 0, 5, 20, 0);
const SUNDAY = new Date(2027, 0, 3, 20, 0);
const used = { daysUsed: MIN_DAYS_USED, lastAskedOn: null };

describe('mayAskForReview', () => {
  it('waits until the app has been used on enough days', () => {
    expect(mayAskForReview({ ...used, daysUsed: MIN_DAYS_USED - 1 }, TUESDAY)).toBe(false);
    expect(mayAskForReview(used, TUESDAY)).toBe(true);
  });

  it('never asks on a Sunday', () => {
    expect(mayAskForReview(used, SUNDAY)).toBe(false);
  });

  it('leaves months between requests', () => {
    const daysAgo = (n: number) => {
      const d = new Date(2027, 0, 5 - n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    expect(mayAskForReview({ ...used, lastAskedOn: daysAgo(MIN_DAYS_BETWEEN_ASKS - 1) }, TUESDAY)).toBe(false);
    expect(mayAskForReview({ ...used, lastAskedOn: daysAgo(MIN_DAYS_BETWEEN_ASKS) }, TUESDAY)).toBe(true);
  });
});

describe('recordUse', () => {
  it('counts each day once', () => {
    useReviewPromptStore.setState({ daysUsed: 0, lastUsedOn: null });
    const { recordUse } = useReviewPromptStore.getState();
    recordUse('2027-01-04');
    recordUse('2027-01-04');
    recordUse('2027-01-05');
    expect(useReviewPromptStore.getState().daysUsed).toBe(2);
  });
});

describe('offerReviewSoon', () => {
  const settle = () => vi.advanceTimersByTimeAsync(SETTLE_MS);
  const lastAskedOn = () => useReviewPromptStore.getState().lastAskedOn;

  beforeEach(() => {
    vi.useFakeTimers({ now: TUESDAY });
    invoke.mockReset().mockResolvedValue(true);
    platform.tauri = true;
    useReviewPromptStore.setState(used);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('asks once the reader has paused, and remembers when', async () => {
    offerReviewSoon();
    await vi.advanceTimersByTimeAsync(SETTLE_MS - 1);
    expect(invoke).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(invoke).toHaveBeenCalledExactlyOnceWith('request_app_review');
    await vi.waitFor(() => expect(lastAskedOn()).toBe('2027-01-05'));

    offerReviewSoon();
    await settle();
    expect(invoke).toHaveBeenCalledOnce();
  });

  it.each(['pointerdown', 'keydown', 'input', 'wheel'])('does not ask when the reader moves on (%s)', async (type) => {
    offerReviewSoon();
    document.body.dispatchEvent(new Event(type, { bubbles: true }));
    await settle();
    expect(invoke).not.toHaveBeenCalled();

    offerReviewSoon();
    await settle();
    expect(invoke).toHaveBeenCalledOnce();
  });

  it('asks once for tasks finished close together', async () => {
    offerReviewSoon();
    await vi.advanceTimersByTimeAsync(SETTLE_MS / 2);
    offerReviewSoon();
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 2);
    expect(invoke).toHaveBeenCalledOnce();
  });

  it('does not ask while the app is in the background', async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    offerReviewSoon();
    await settle();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('does not ask on returning to the app after leaving it', async () => {
    offerReviewSoon();
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('does not ask when the wait runs into Sunday', async () => {
    vi.setSystemTime(new Date(2027, 0, 2, 23, 59, 59));
    offerReviewSoon();
    await settle();
    expect(new Date().getDay()).toBe(0);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('does not ask again while the store has yet to answer', async () => {
    invoke.mockReturnValue(new Promise<boolean>(() => {}));
    offerReviewSoon();
    await settle();
    offerReviewSoon();
    await settle();
    expect(invoke).toHaveBeenCalledOnce();
    expect(lastAskedOn()).toBe('2027-01-05');
  });

  it('tries again later when the store did not take the request', async () => {
    invoke.mockResolvedValueOnce(false);
    offerReviewSoon();
    await settle();
    await vi.waitFor(() => expect(lastAskedOn()).toBeNull());
    expect(invoke).toHaveBeenCalledOnce();
  });

  it('stays silent when the request fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    invoke.mockRejectedValueOnce(new Error('no plugin'));
    offerReviewSoon();
    await settle();
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    await vi.waitFor(() => expect(lastAskedOn()).toBeNull());
  });

  it('does nothing outside the app', async () => {
    platform.tauri = false;
    offerReviewSoon();
    await settle();
    expect(invoke).not.toHaveBeenCalled();
  });
});
