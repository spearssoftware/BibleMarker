import { Button } from '@/components/shared';
import type { TodaysReadingPrompt } from '@/hooks/useTodaysReadingPrompt';
import { readingLabel } from '@/lib/readingPlans';
import { usePanelStore } from '@/stores/panelStore';
import { goToChapter } from './planActions';

/** The strip under the top bar that offers today's plan reading. */
export function TodaysReadingBanner({ first, others, dismiss }: TodaysReadingPrompt) {
  return (
    <section
      aria-label="Today's reading"
      className="flex items-center gap-3 px-4 py-2 bg-scripture-accent/15 text-scripture-text border-b border-scripture-accent/30"
    >
      <div className="min-w-0 flex-1">
        <p className="font-medium">Today's reading: {readingLabel(first.reading)}</p>
        <p className="text-sm text-scripture-muted">
          {first.name} · Day {first.day}
          {others > 0 && (
            <>
              {' · '}
              <button
                type="button"
                onClick={() => usePanelStore.getState().openPanel('plans')}
                className="underline hover:text-scripture-text"
              >
                {others} more today
              </button>
            </>
          )}
        </p>
      </div>
      <Button size="sm" className="flex-shrink-0" onClick={() => goToChapter(first.reading.chapters[0])}>
        Start reading
      </Button>
      <button
        type="button"
        onClick={dismiss}
        className="-mr-2 p-2 flex-shrink-0 text-scripture-muted hover:text-scripture-text"
        aria-label="Hide until tomorrow"
      >
        ✕
      </button>
    </section>
  );
}
