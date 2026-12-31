import { CheckIcon } from '@phosphor-icons/react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, Checkbox } from '@/components/shared';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import { useTodayLocal } from '@/hooks/useTodayLocal';
import {
  completedDays,
  dayDateLabel,
  daysBehindLabel,
  dueDate,
  generateSchedule,
  isSupportedPlan,
  planName,
  planProgress,
} from '@/lib/readingPlans';
import { confirmAndRemovePlan, goToReading, markDayComplete, shiftPlanDates, unmarkDay } from './planActions';
import { PageHeading } from './PageHeading';
import { PlanChapterList } from './PlanChapterList';

interface PlanDetailProps {
  planId: string;
  /** The day to open on, instead of the first incomplete one. */
  initialDay?: number;
  onBack: () => void;
}

export function PlanDetail({ planId, initialDay, onBack }: PlanDetailProps) {
  const plan = useReadingPlanStore((state) => state.plans.find((p) => p.id === planId));
  const dayRows = useReadingPlanStore((state) => state.dayRows);
  const today = useTodayLocal();
  const supported = plan !== undefined && isSupportedPlan(plan);
  const schedule = useMemo(() => (plan && supported ? generateSchedule(plan.scope, plan.days) : []), [plan, supported]);
  const done = useMemo(() => (plan ? completedDays(plan, dayRows) : new Set<number>()), [plan, dayRows]);

  const rowRef = useRef<HTMLOListElement>(null);
  const inFlightRef = useRef(new Set<number>());
  // Opens on the first incomplete day, or the last day of a finished plan.
  const [selected, setSelected] = useState(() => {
    if (initialDay !== undefined && initialDay <= schedule.length) return initialDay;
    let day = 1;
    while (day < schedule.length && done.has(day)) day++;
    return day;
  });

  // The plan can disappear while open (a sync removed it); there is nothing left to show.
  useLayoutEffect(() => {
    if (!plan || !supported) onBack();
  }, [plan, supported, onBack]);

  // Centers the picked day. The row is the positioned scroller, so offsetLeft is relative to it.
  useLayoutEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>(`[data-day="${selected}"]`);
    if (row && chip) row.scrollLeft = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
  }, [selected]);

  if (!plan || !supported) return null;

  const reading = schedule[selected - 1];
  const progress = planProgress(plan, dayRows, today);
  const daysBehind = progress.status === 'active' ? progress.daysBehind : 0;

  /** Drops a second tap on the same box while its save is running. */
  const once = async (key: number, save: () => Promise<unknown>) => {
    if (inFlightRef.current.has(key)) return;
    inFlightRef.current.add(key);
    try {
      await save();
    } finally {
      inFlightRef.current.delete(key);
    }
  };

  const handleDelete = async () => {
    if (await confirmAndRemovePlan(plan.id)) onBack();
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col mx-auto w-full max-w-xl">
      <div className="flex-shrink-0 flex items-center gap-3 p-4 pb-2">
        <Button variant="ghost" size="sm" onClick={onBack}>
          Back
        </Button>
        <PageHeading className="flex-1 min-w-0 text-base font-ui break-words">{planName(plan)}</PageHeading>
      </div>

      <ol
        ref={rowRef}
        aria-label="Days"
        className="relative flex-shrink-0 flex gap-2 overflow-x-auto custom-scrollbar px-4 py-2"
      >
        {schedule.map(({ day }) => {
          const date = dayDateLabel(dueDate(plan.startDate, day), today);
          const complete = done.has(day);
          return (
            <li key={day} data-day={day} className="flex-shrink-0">
              <button
                type="button"
                aria-pressed={day === selected}
                aria-label={`Day ${day}, ${date}${complete ? ', complete' : ''}`}
                onClick={() => setSelected(day)}
                className={`relative w-[72px] py-2 rounded-lg border-2 text-center text-scripture-text transition-colors ${
                  day === selected
                    ? 'border-scripture-accent bg-scripture-accent/15'
                    : 'border-transparent bg-scripture-elevated hover:bg-scripture-border/50'
                }`}
              >
                <span className="block font-semibold">{day}</span>
                <span className="block text-xs text-scripture-muted">{date}</span>
                {complete && (
                  <CheckIcon size={14} weight="bold" className="absolute top-1 right-1.5 text-scripture-accent" aria-hidden />
                )}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-2 space-y-2">
        <PlanChapterList plan={plan} reading={reading} />
        {daysBehind > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-scripture-muted">{daysBehindLabel(daysBehind)}</span>
            <Button variant="secondary" size="sm" onClick={() => shiftPlanDates(plan.id)}>
              Shift my dates
            </Button>
          </div>
        )}
        <div className="pt-8">
          <Button variant="destructive" size="sm" onClick={handleDelete}>
            Delete plan
          </Button>
        </div>
      </div>

      <div className="flex-shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-t border-scripture-border/50">
        <Checkbox
          id={`plan-${plan.id}-day-${selected}`}
          label={`Day ${selected} complete`}
          checked={done.has(selected)}
          onChange={(e) => {
            const complete = e.target.checked;
            void once(selected, () => (complete ? markDayComplete(plan.id, selected) : unmarkDay(plan.id, selected)));
          }}
        />
        <Button onClick={() => goToReading(plan.id, reading)}>Start reading</Button>
      </div>
    </div>
  );
}
