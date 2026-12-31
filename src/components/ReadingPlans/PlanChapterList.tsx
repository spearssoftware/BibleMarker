import { useRef } from 'react';
import { Checkbox } from '@/components/shared';
import { bookName, completedDays, hasChapterRow, readingPlanChapterId } from '@/lib/readingPlans';
import type { ScheduleDay } from '@/lib/readingPlans';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import type { ReadingPlan } from '@/types';
import { goToPlanChapter, setChapterRead } from './planActions';

/** A day's chapters: the box ticks one, its name opens it. */
export function PlanChapterList({ plan, reading }: { plan: ReadingPlan; reading: ScheduleDay }) {
  const dayRows = useReadingPlanStore((s) => s.dayRows);
  const chapterRows = useReadingPlanStore((s) => s.chapterRows);
  const inFlightRef = useRef(new Set<string>());
  const dayDone = completedDays(plan, dayRows).has(reading.day);

  return (
    <ul aria-label={`Day ${reading.day} chapters`}>
      {reading.chapters.map((c) => {
        const id = readingPlanChapterId(plan.id, c);
        const name = `${bookName(c.bookId)} ${c.chapter}`;
        return (
          <li key={id} className="flex items-center gap-4">
            <Checkbox
              id={`plan-${id}`}
              aria-label={`${name} read`}
              className="w-6 h-6"
              checked={dayDone || hasChapterRow(chapterRows, plan.id, c)}
              onChange={(e) => {
                // Drops a second tap on the same box while its save is running.
                if (inFlightRef.current.has(id)) return;
                inFlightRef.current.add(id);
                void setChapterRead(plan.id, reading.day, c, e.target.checked).finally(() => inFlightRef.current.delete(id));
              }}
            />
            <button
              type="button"
              onClick={() => goToPlanChapter(plan.id, reading.day, c)}
              className="flex-1 min-w-0 min-h-[48px] flex items-center justify-between gap-3 text-left text-lg text-scripture-text hover:text-scripture-accent"
            >
              {name}
              <span aria-hidden className="text-scripture-muted">
                ›
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
