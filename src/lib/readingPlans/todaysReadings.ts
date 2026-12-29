import type { ReadingPlan, ReadingPlanDay } from '@/types/readingPlan';
import { daysBetween, dueDate, todayLocal } from './dates';
import { planName } from './labels';
import { planProgress, sortPlans } from './progress';
import type { ScheduleDay } from './schedule';

export interface DueReading {
  planId: string;
  name: string;
  day: number;
  reading: ScheduleDay;
}

/**
 * The reading each plan is waiting for today, in list order. A plan that is
 * ahead asks for nothing. A plan that is behind asks for one reading a day, so
 * finishing one does not bring up the next overdue one straight away.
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
    const readToday = dayRows.some(
      (row) => row.planId === plan.id && todayLocal(new Date(row.completedAt)) === today
    );
    if (progress.daysBehind > 0 && readToday) continue;
    due.push({ planId: plan.id, name: planName(plan), day: progress.day, reading: progress.reading });
  }
  return due;
}
