import type { ReadingPlanScope } from '@/types';
import { completedDays, hasChapterRow } from '@/lib/readingPlans';
import type { ChapterRef, ScheduleDay } from '@/lib/readingPlans';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import { useBibleStore } from '@/stores/bibleStore';
import { usePlanPageStore } from '@/stores/planPageStore';
import { toast } from '@/stores/toastStore';
import { track } from '@/lib/telemetry';
import { offerReviewSoon } from '@/lib/reviewPrompt';
import { confirmDialog } from '@/stores/confirmDialogStore';

export const SAVE_ERROR = "Couldn't save your reading plan. Try again.";

/** Runs a store write; a failure is logged and shown as a toast, and the caller's screen stays as it was. */
export async function runPlanAction(fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn();
    return true;
  } catch (error) {
    console.error('Reading plan action failed:', error);
    toast.error(SAVE_ERROR);
    return false;
  }
}

export const startPlan = async (scope: ReadingPlanScope, days: number) => {
  const ok = await runPlanAction(() => useReadingPlanStore.getState().createPlan(scope, days));
  if (ok) track('plan_started');
  return ok;
};

function dayCompleted(): void {
  track('plan_day_completed');
  offerReviewSoon();
}

/** Resolves true when the day is saved as complete; the event is counted only for the call that wrote it. */
export const markDayComplete = async (planId: string, day: number) => {
  let wrote = false;
  const ok = await runPlanAction(async () => {
    wrote = await useReadingPlanStore.getState().completeDay(planId, day);
  });
  if (ok && wrote) dayCompleted();
  return ok;
};

export const unmarkDay = (planId: string, day: number) =>
  runPlanAction(() => useReadingPlanStore.getState().uncompleteDay(planId, day));

/** Ticking a day's last chapter completes the day, which counts like completing it directly. */
export const setChapterRead = async (planId: string, day: number, ref: ChapterRef, read: boolean) => {
  let completed = false;
  const ok = await runPlanAction(async () => {
    completed = await useReadingPlanStore.getState().setChapterRead(planId, day, ref, read);
  });
  if (ok && completed) dayCompleted();
  return ok;
};

export const shiftPlanDates = (planId: string) =>
  runPlanAction(() => useReadingPlanStore.getState().shiftDates(planId));

export const removePlan = (planId: string) =>
  runPlanAction(() => useReadingPlanStore.getState().deletePlan(planId));

export function goToChapter(ref: ChapterRef): void {
  useBibleStore.getState().setLocation(ref.bookId, ref.chapter);
}

/** Opens a day at its first unread chapter; a day already read opens at its start. */
export function goToReading(planId: string, { day, chapters }: ScheduleDay): void {
  const { plans, dayRows, chapterRows } = useReadingPlanStore.getState();
  const plan = plans.find((p) => p.id === planId);
  const complete = plan !== undefined && completedDays(plan, dayRows).has(day);
  const unread = complete ? undefined : chapters.find((c) => !hasChapterRow(chapterRows, planId, c));
  goToPlanChapter(planId, day, unread ?? chapters[0]);
}

/** Leaves the plan page for a chapter of the day the reader picked, so the chapter's end can complete that day. */
export function goToPlanChapter(planId: string, day: number, ref: ChapterRef): void {
  useReadingPlanStore.getState().pickDay({ planId, day });
  usePlanPageStore.getState().hide();
  goToChapter(ref);
}

/** Asks first; resolves true only when the plan was confirmed and deleted. */
export async function confirmAndRemovePlan(planId: string): Promise<boolean> {
  const confirmed = await confirmDialog({
    title: 'Delete this plan?',
    message: 'Your marks and notes in the text are not affected.',
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
  });
  return confirmed && removePlan(planId);
}
