import { Button } from '@/components/shared';
import type { TodaysReadingPrompt } from '@/hooks/useTodaysReadingPrompt';
import { daysBehindLabel, readingLabel } from '@/lib/readingPlans';
import { usePanelStore } from '@/stores/panelStore';
import { goToReading } from './planActions';

function PlansLink({ planId, children }: { planId?: string; children: string }) {
  return (
    <button
      type="button"
      onClick={() => usePanelStore.getState().openPanel('plans', { plansInitialPlanId: planId })}
      className="underline hover:text-scripture-text"
    >
      {children}
    </button>
  );
}

/** The strip under the top bar that offers today's plan reading, or the next one while catching up. */
export function TodaysReadingBanner({ first, readOn, others, dismiss }: TodaysReadingPrompt) {
  const title = readOn ? 'Next' : "Today's reading";
  return (
    <section
      aria-label={title}
      className={`flex items-center gap-3 px-4 py-2 text-scripture-text border-b ${
        readOn ? 'border-scripture-border/50' : 'bg-scripture-accent/15 border-scripture-accent/30'
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className={readOn ? undefined : 'font-medium'}>
          {title}: {readingLabel(first.reading)}
        </p>
        <p className="text-sm text-scripture-muted">
          {/* The plan's name gives way so the strip stays two lines on a phone. */}
          {first.daysBehind === 0 && `${first.name} · `}Day {first.day}
          {first.daysBehind > 0 && (
            <>
              {' · '}
              <PlansLink planId={first.planId}>{daysBehindLabel(first.daysBehind)}</PlansLink>
            </>
          )}
          {others > 0 && (
            <>
              {' · '}
              <PlansLink>{`${others} more today`}</PlansLink>
            </>
          )}
        </p>
      </div>
      <Button
        variant={readOn ? 'secondary' : 'primary'}
        size="sm"
        className="flex-shrink-0"
        onClick={() => goToReading(first.planId, first.reading)}
      >
        {readOn ? 'Read on' : 'Start reading'}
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
