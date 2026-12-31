import type { ReadingPlan, ReadingPlanChapter, ReadingPlanDay } from '@/types/readingPlan';
import { chapterCount, isValidScope } from './chapters';
import type { ChapterRef } from './chapters';
import { daysBehind, daysBetween, dueDate, isValidDateString } from './dates';
import { SCHEDULE_VERSION, generateSchedule } from './schedule';
import type { ScheduleDay } from './schedule';

export type PlanProgress =
  | { status: 'unsupported' }
  | { status: 'finished' }
  | { status: 'active'; day: number; totalDays: number; reading: ScheduleDay; daysBehind: number };

export function readingPlanDayId(planId: string, day: number): string {
  return `${planId}:${day}`;
}

export function readingPlanChapterId(planId: string, { bookId, chapter }: ChapterRef): string {
  return `${planId}:${bookId}:${chapter}`;
}

/** Whether the chapter was ticked on its own; a completed day covers its chapters without this. */
export function hasChapterRow(
  chapterRows: readonly ReadingPlanChapter[],
  planId: string,
  ref: ChapterRef
): boolean {
  const id = readingPlanChapterId(planId, ref);
  return chapterRows.some((row) => row.id === id);
}

/**
 * `dayRows` plus a row for each day whose chapters are all ticked but which has no
 * row of its own. That happens when two devices each finish part of a day offline:
 * neither saw the last chapter go, so neither wrote the day.
 */
export function withFinishedDays(
  plans: readonly ReadingPlan[],
  dayRows: readonly ReadingPlanDay[],
  chapterRows: readonly ReadingPlanChapter[]
): ReadingPlanDay[] {
  const result = [...dayRows];
  if (chapterRows.length === 0) return result;
  const byId = new Map(chapterRows.map((row) => [row.id, row]));
  for (const plan of plans) {
    if (!isSupportedPlan(plan)) continue;
    const done = completedDays(plan, dayRows);
    for (const { day, chapters } of generateSchedule(plan.scope, plan.days)) {
      if (done.has(day)) continue;
      const rows = chapters.map((c) => byId.get(readingPlanChapterId(plan.id, c)));
      if (!rows.every((row) => row !== undefined)) continue;
      const completedAt = new Date(Math.max(...rows.map((row) => new Date(row.completedAt).getTime())));
      result.push({ id: readingPlanDayId(plan.id, day), planId: plan.id, day, completedAt, updatedAt: completedAt });
    }
  }
  return result;
}

/** False for plans written by a newer version: unknown schedule rule or a scope this build cannot read. */
export function isSupportedPlan(plan: ReadingPlan): boolean {
  return (
    plan.scheduleVersion === SCHEDULE_VERSION &&
    isValidScope(plan.scope) &&
    Number.isInteger(plan.days) &&
    plan.days >= 1 &&
    plan.days <= chapterCount(plan.scope) &&
    isValidDateString(plan.startDate)
  );
}

/** Completed day numbers of `plan`; rows of other plans and days beyond its length are ignored. */
export function completedDays(plan: ReadingPlan, dayRows: readonly ReadingPlanDay[]): Set<number> {
  const done = new Set<number>();
  for (const row of dayRows) {
    if (row.planId === plan.id && Number.isInteger(row.day) && row.day >= 1 && row.day <= plan.days) {
      done.add(row.day);
    }
  }
  return done;
}

export function planProgress(
  plan: ReadingPlan,
  dayRows: readonly ReadingPlanDay[],
  today: string
): PlanProgress {
  if (!isSupportedPlan(plan)) return { status: 'unsupported' };
  const done = completedDays(plan, dayRows);
  let day = 1;
  while (day <= plan.days && done.has(day)) day++;
  if (day > plan.days) return { status: 'finished' };
  return {
    status: 'active',
    day,
    totalDays: plan.days,
    reading: generateSchedule(plan.scope, plan.days)[day - 1],
    daysBehind: daysBehind(plan.startDate, day, today),
  };
}

/** Whether the plan has a reading due today or earlier. */
export function isReadingDue(plan: ReadingPlan, progress: PlanProgress, today: string): boolean {
  return progress.status === 'active' && daysBetween(today, dueDate(plan.startDate, progress.day)) <= 0;
}

/** Unfinished plans first, newest first within each group. */
export function sortPlans(
  plans: readonly ReadingPlan[],
  dayRows: readonly ReadingPlanDay[]
): ReadingPlan[] {
  const keyed = plans.map((plan) => ({
    plan,
    finished: Number(isSupportedPlan(plan) && completedDays(plan, dayRows).size >= plan.days),
    created: new Date(plan.createdAt).getTime(),
  }));
  keyed.sort((a, b) => a.finished - b.finished || b.created - a.created);
  return keyed.map(({ plan }) => plan);
}
