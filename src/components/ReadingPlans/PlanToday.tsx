import { CheckIcon } from '@phosphor-icons/react';
import { Button } from '@/components/shared';
import { useTodayLocal } from '@/hooks/useTodayLocal';
import {
  completedDays,
  dayDateLabel,
  daysBehindLabel,
  daysBetween,
  dueDate,
  planName,
  readingLabel,
} from '@/lib/readingPlans';
import type { PlanProgress } from '@/lib/readingPlans';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import type { ReadingPlan } from '@/types';
import { PlanChapterList } from './PlanChapterList';
import { goToReading, shiftPlanDates } from './planActions';

const DAYS_SHOWN = 5;

type ActiveProgress = Extract<PlanProgress, { status: 'active' }>;

interface PlanTodayProps {
  plan: ReadingPlan;
  progress: ActiveProgress;
  onOpenDay: (day?: number) => void;
}

/** One plan on the plan page: the days around today, then today's chapters, or what comes next once they are read. */
export function PlanToday({ plan, progress, onOpenDay }: PlanTodayProps) {
  const dayRows = useReadingPlanStore((s) => s.dayRows);
  const today = useTodayLocal();
  const done = completedDays(plan, dayRows);
  // Past the last day once the plan's dates have run out.
  const todaysDay = Math.max(1, daysBetween(plan.startDate, today) + 1);
  const daysAway = daysBetween(today, dueDate(plan.startDate, progress.day));
  const due = daysAway <= 0;
  const day = due ? progress.day : Math.min(todaysDay, plan.days);
  const firstShown = Math.max(1, Math.min(day - 3, plan.days - DAYS_SHOWN + 1));
  const shown = Array.from({ length: Math.min(DAYS_SHOWN, plan.days) }, (_, i) => firstShown + i);

  return (
    <section aria-label={planName(plan)} className="space-y-5">
      <p className="text-scripture-muted">
        {planName(plan)} · Day {day}
      </p>

      <ol aria-label="Days" className="flex gap-4 sm:gap-6 justify-between sm:justify-start">
        {shown.map((n) => {
          const complete = done.has(n);
          const isToday = n === todaysDay;
          const label = isToday ? 'Today' : `Day ${n}`;
          return (
            <li key={n}>
              <button
                type="button"
                onClick={() => onOpenDay(n)}
                aria-label={`Day ${n}${isToday ? ', today' : ''}${complete ? ', complete' : ''}`}
                className="flex flex-col items-center gap-1 text-xs text-scripture-muted"
              >
                <span
                  aria-hidden
                  className={`flex h-11 w-11 items-center justify-center rounded-full border-2 text-base font-semibold ${
                    complete
                      ? 'border-scripture-accent bg-scripture-accent text-scripture-onAccent'
                      : `bg-scripture-elevated text-scripture-text ${n === day ? 'border-scripture-accent' : 'border-transparent'}`
                  }`}
                >
                  {complete ? <CheckIcon size={20} weight="bold" /> : n}
                </span>
                {label}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="rounded-3xl bg-scripture-surface p-5 ring-1 ring-scripture-border/50 space-y-4">
        {due ? (
          <>
            <PlanChapterList plan={plan} reading={progress.reading} />
            <Button fullWidth size="lg" onClick={() => goToReading(plan.id, progress.reading)}>
              Start reading
            </Button>
            {progress.daysBehind > 0 && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-scripture-muted">{daysBehindLabel(progress.daysBehind)}</span>
                <Button variant="secondary" size="sm" onClick={() => shiftPlanDates(plan.id)}>
                  Shift my dates
                </Button>
              </div>
            )}
          </>
        ) : (
          <>
            <div>
              <p className="text-sm text-scripture-muted">
                {daysAway === 1 ? 'Tomorrow' : dayDateLabel(dueDate(plan.startDate, progress.day), today)}
              </p>
              <p className="text-xl text-scripture-text">{readingLabel(progress.reading)}</p>
            </div>
            <Button variant="secondary" fullWidth onClick={() => goToReading(plan.id, progress.reading)}>
              Read ahead
            </Button>
          </>
        )}
      </div>

      <Button variant="ghost" size="sm" onClick={() => onOpenDay()}>
        See all days
      </Button>
    </section>
  );
}
