import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/shared';
import { useChromeStore } from '@/stores/chromeStore';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import { isReadingDue, planName, planProgress, sortPlans } from '@/lib/readingPlans';
import { useTodayLocal } from '@/hooks/useTodayLocal';
import type { ReadingPlan, ReadingPlanScope } from '@/types';
import { NewPlanForm } from './NewPlanForm';
import { PlanCard } from './PlanCard';
import { PlanDetail } from './PlanDetail';
import { PlanToday } from './PlanToday';

type View =
  | { kind: 'today' }
  | { kind: 'list' }
  | { kind: 'new'; scope?: ReadingPlanScope; days?: number }
  | { kind: 'detail'; planId: string; day?: number; from: 'today' | 'list' };

const STARTERS: { label: string; scope: ReadingPlanScope; days: number }[] = [
  { label: 'Whole Bible', scope: { kind: 'bible' }, days: 365 },
  { label: 'New Testament', scope: { kind: 'nt' }, days: 90 },
  { label: 'John', scope: { kind: 'book', bookId: 'John' }, days: 21 },
];

/** Moves focus to the heading of the view that just opened, which also reads it out. */
function PageHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <h2 ref={ref} tabIndex={-1} className="text-2xl font-semibold text-scripture-text outline-none!">
      {children}
    </h2>
  );
}

const Scroller = ({ children }: { children: ReactNode }) => (
  <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
    <div className="mx-auto w-full max-w-xl px-5 py-6 space-y-5">{children}</div>
  </div>
);

/** Plan mode's own page: today's reading, all plans, and starting one. */
export function PlanPage() {
  const plans = useReadingPlanStore((state) => state.plans);
  const dayRows = useReadingPlanStore((state) => state.dayRows);
  const loaded = useReadingPlanStore((state) => state.loaded);
  const loadPlans = useReadingPlanStore((state) => state.loadPlans);
  const [view, setView] = useState<View>({ kind: 'today' });
  const [loadFailed, setLoadFailed] = useState(false);
  const today = useTodayLocal();

  // The text underneath may have been left with the top bar scrolled away.
  useEffect(() => useChromeStore.getState().reveal(), []);

  const load = useCallback(() => {
    loadPlans().catch((error) => {
      console.error('Loading reading plans failed:', error);
      setLoadFailed(true);
    });
  }, [loadPlans]);

  useEffect(load, [load]);

  const retry = () => {
    setLoadFailed(false);
    load();
  };

  const showToday = useCallback(() => setView({ kind: 'today' }), []);
  const showList = useCallback(() => setView({ kind: 'list' }), []);

  const body = () => {
    if (view.kind === 'detail') {
      return (
        <PlanDetail
          planId={view.planId}
          initialDay={view.day}
          onBack={view.from === 'list' ? showList : showToday}
        />
      );
    }

    if (view.kind === 'new') {
      return (
        <Scroller>
          <PageHeading>New plan</PageHeading>
          <NewPlanForm
            initialScope={view.scope}
            initialDays={view.days}
            onCancel={showToday}
            onCreated={showToday}
          />
        </Scroller>
      );
    }

    if (!loaded) {
      if (!loadFailed) return null;
      return (
        <Scroller>
          <p role="alert" className="text-scripture-error">
            Couldn't load your reading plans.
          </p>
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        </Scroller>
      );
    }

    if (plans.length === 0) {
      return (
        <Scroller>
          <PageHeading>Start a reading plan</PageHeading>
          <p className="text-scripture-muted">
            Pick what to read and how many days to take. Each day's chapters will be waiting here.
          </p>
          <ul className="space-y-3">
            {STARTERS.map(({ label, scope, days }) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => setView({ kind: 'new', scope, days })}
                  className="w-full flex items-center justify-between gap-3 rounded-2xl border border-scripture-border/50 bg-scripture-surface px-5 py-4 text-left hover:bg-scripture-elevated transition-colors"
                >
                  <span className="text-lg font-medium text-scripture-text">{label}</span>
                  <span className="text-scripture-muted">
                    {days} days <span aria-hidden>›</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Button variant="secondary" fullWidth onClick={() => setView({ kind: 'new' })}>
            Choose my own
          </Button>
        </Scroller>
      );
    }

    const sorted = sortPlans(plans, dayRows).map((plan) => ({ plan, progress: planProgress(plan, dayRows, today) }));

    if (view.kind === 'list') {
      return (
        <Scroller>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={showToday}>
              Back
            </Button>
            <PageHeading>My plans</PageHeading>
          </div>
          <ul className="space-y-3">
            {sorted.map(({ plan, progress }) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                progress={progress}
                onOpen={() => setView({ kind: 'detail', planId: plan.id, from: 'list' })}
              />
            ))}
          </ul>
          <Button variant="primary" onClick={() => setView({ kind: 'new' })}>
            New plan
          </Button>
        </Scroller>
      );
    }

    const openDay = (plan: ReadingPlan) => (day?: number) =>
      setView({ kind: 'detail', planId: plan.id, day, from: 'today' });
    const isDue = ({ plan, progress }: (typeof sorted)[number]) => isReadingDue(plan, progress, today);
    // A plan with something to read comes before one that is done for today.
    const active = [...sorted.filter(isDue), ...sorted.filter((p) => !isDue(p))];
    const anyActive = active.some(({ progress }) => progress.status === 'active');
    const finished = sorted.find(({ progress }) => progress.status === 'finished');
    const heading = active.some(isDue) ? "Today's reading" : anyActive ? 'Done for today' : finished ? 'Plan finished' : 'Reading plans';

    return (
      <Scroller>
        {/* Keyed so a reading finished here is announced like one finished in the text. */}
        <PageHeading key={heading}>{heading}</PageHeading>
        {!anyActive && (
          <p className="text-scripture-muted">
            {finished ? `You finished ${planName(finished.plan)}.` : 'Your plans need a newer version of BibleMarker.'}
          </p>
        )}
        {active.map(
          ({ plan, progress }) =>
            progress.status === 'active' && (
              <PlanToday key={plan.id} plan={plan} progress={progress} onOpenDay={openDay(plan)} />
            )
        )}
        <div className="flex flex-wrap gap-3 border-t border-scripture-border/30 pt-5">
          <Button variant="secondary" size="sm" onClick={showList}>
            My plans
          </Button>
          <Button variant={anyActive ? 'secondary' : 'primary'} size="sm" onClick={() => setView({ kind: 'new' })}>
            New plan
          </Button>
        </div>
      </Scroller>
    );
  };

  return (
    <div
      data-plan-page
      className="absolute inset-0 flex flex-col bg-scripture-bg font-ui"
      style={{ paddingTop: 'var(--top-chrome-inset, 0px)' }}
    >
      {body()}
    </div>
  );
}
