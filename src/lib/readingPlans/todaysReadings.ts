import type { ReadingPlan, ReadingPlanDay } from '@/types/readingPlan';
import { daysBetween, dueDate, todayLocal } from './dates';
import { planName } from './labels';
import { completedDays, planProgress, sortPlans } from './progress';
import { generateSchedule } from './schedule';
import type { ScheduleDay } from './schedule';

export interface DueReading {
  planId: string;
  name: string;
  day: number;
  reading: ScheduleDay;
  daysBehind: number;
  /**
   * For a plan that is still behind, the days already finished today. When there
   * are any, this reading is an offer to read on, not the day's prompt.
   */
  finishedToday: ScheduleDay[];
}

/**
 * The reading each plan is waiting for today, in list order, with offers to read
 * on after the rest. A plan that is ahead asks for nothing.
 */
export function todaysReadings(
  plans: readonly ReadingPlan[],
  dayRows: readonly ReadingPlanDay[],
  today: string
): DueReading[] {
  const due: DueReading[] = [];
  for (const plan of sortPlans(plans, dayRows)) {
    const progress = planProgress(plan, dayRows, today);
    if (progress.status !== 'active') continue;
    if (daysBetween(today, dueDate(plan.startDate, progress.day)) > 0) continue;
    let finishedToday: ScheduleDay[] = [];
    if (progress.daysBehind > 0) {
      const rows = dayRows.filter((row) => todayLocal(new Date(row.completedAt)) === today);
      const days = completedDays(plan, rows);
      if (days.size > 0) {
        finishedToday = generateSchedule(plan.scope, plan.days).filter((_, i) => days.has(i + 1));
      }
    }
    due.push({
      planId: plan.id,
      name: planName(plan),
      day: progress.day,
      reading: progress.reading,
      daysBehind: progress.daysBehind,
      finishedToday,
    });
  }
  return due.sort((a, b) => Number(a.finishedToday.length > 0) - Number(b.finishedToday.length > 0));
}
