import { useEffect, useRef } from 'react';
import type { ChapterPlanEntry } from '@/lib/readingPlans';
import { bookName } from '@/lib/readingPlans';
import { Button } from '@/components/shared';
import { useBibleStore } from '@/stores/bibleStore';
import { goToPlanChapter, setChapterRead } from './planActions';

interface ReaderPlanEndActionsProps {
  entries: ChapterPlanEntry[];
  onComplete: (planId: string, day: number) => void;
  /** Plan ids with a save in flight. */
  pending: ReadonlySet<string>;
}

/** What each plan offers at the end of the chapter, stacked in list order. */
export function ReaderPlanEndActions({ entries, onComplete, pending }: ReaderPlanEndActionsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const countRef = useRef(entries.length);

  // Completing one of two plans removes the pressed button; its focus goes to the plan that is left.
  useEffect(() => {
    const removed = entries.length < countRef.current;
    countRef.current = entries.length;
    if (removed && document.activeElement === document.body) {
      ref.current?.querySelector('button')?.focus({ preventScroll: true });
    }
  }, [entries.length]);

  return (
    <div ref={ref} className="select-none mt-6 space-y-4" data-reader-plan-actions>
      {entries.map(({ planId, name, day, nextInDay }) => (
        <section key={planId} aria-label={name} className="space-y-2">
          {/* Two plans on one chapter would otherwise show two buttons that look the same. */}
          {entries.length > 1 && <p className="text-sm text-scripture-muted">{name}</p>}
          {nextInDay ? (
            <Button
              variant="primary"
              onClick={() => {
                // Moving on finishes this chapter, so "Start reading" can pick up from the next one.
                const { currentBook: bookId, currentChapter: chapter } = useBibleStore.getState();
                goToPlanChapter(planId, day, nextInDay);
                void setChapterRead(planId, day, { bookId, chapter }, true);
              }}
            >
              Continue to {bookName(nextInDay.bookId)} {nextInDay.chapter}
            </Button>
          ) : (
            <Button variant="primary" disabled={pending.has(planId)} onClick={() => onComplete(planId, day)}>
              Mark day {day} complete
            </Button>
          )}
        </section>
      ))}
    </div>
  );
}
