/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { useCountDaysUsed } from '../useCountDaysUsed';
import { useReviewPromptStore } from '@/stores/reviewPromptStore';

let visibility: DocumentVisibilityState = 'visible';
const setVisibility = (state: DocumentVisibilityState) => {
  visibility = state;
  document.dispatchEvent(new Event('visibilitychange'));
};
const daysUsed = () => useReviewPromptStore.getState().daysUsed;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2027, 0, 4, 21, 0) });
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  useReviewPromptStore.setState({ daysUsed: 0, lastUsedOn: null });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('counts a day the app is opened or returned to, but not one in the background', () => {
  renderHook(() => useCountDaysUsed());
  expect(daysUsed()).toBe(1);

  setVisibility('hidden');
  vi.setSystemTime(new Date(2027, 0, 5, 9, 0));
  setVisibility('hidden');
  expect(daysUsed()).toBe(1);

  vi.setSystemTime(new Date(2027, 0, 6, 9, 0));
  setVisibility('visible');
  expect(daysUsed()).toBe(2);
});
