import { useEffect } from 'react';
import { Button, ToggleSwitch } from '@/components/shared';
import { useTodayLocal } from '@/hooks/useTodayLocal';
import { daysBehindLabel, planName, planProgress, sortPlans } from '@/lib/readingPlans';
import type { PlanProgress } from '@/lib/readingPlans';
import { usePanelStore } from '@/stores/panelStore';
import { useReadingPlanStore } from '@/stores/readingPlanStore';

function statusLabel(progress: PlanProgress): string {
  if (progress.status === 'unsupported') return 'Needs a newer version of BibleMarker';
  if (progress.status === 'finished') return 'Finished';
  const day = `Day ${progress.day} of ${progress.totalDays}`;
  return progress.daysBehind > 0 ? `${day} · ${daysBehindLabel(progress.daysBehind)}` : day;
}

/** The reading prompt's switch and a way into each plan. The plans themselves open in their own panel. */
export function ReadingPlansSection() {
  const plans = useReadingPlanStore((s) => s.plans);
  const dayRows = useReadingPlanStore((s) => s.dayRows);
  const promptEnabled = useReadingPlanStore((s) => s.promptEnabled);
  const setPromptEnabled = useReadingPlanStore((s) => s.setPromptEnabled);
  const loadPlans = useReadingPlanStore((s) => s.loadPlans);
  const today = useTodayLocal();

  useEffect(() => {
    loadPlans().catch((error) => console.error('Loading reading plans failed:', error));
  }, [loadPlans]);

  const openPlans = (plansInitialPlanId?: string) =>
    usePanelStore.getState().openPanel('plans', { plansInitialPlanId });

  return (
    <div role="tabpanel" id="settings-tabpanel-plans" aria-labelledby="settings-tab-plans" className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-ui font-semibold text-scripture-text">Today's reading prompt</h3>
          <p className="mt-1 text-sm text-scripture-muted">
            Shows your plan's next reading at the top of the page. Your plans keep working when this is off. Applies to
            this device only.
          </p>
        </div>
        <ToggleSwitch checked={promptEnabled} onChange={setPromptEnabled} label="Show today's reading prompt" />
      </div>

      <section className="space-y-3">
        <h3 className="text-base font-ui font-semibold text-scripture-text">Your plans</h3>
        {plans.length === 0 ? (
          <p className="text-sm text-scripture-muted">No reading plans yet.</p>
        ) : (
          <ul className="space-y-2">
            {sortPlans(plans, dayRows).map((plan) => {
              const progress = planProgress(plan, dayRows, today);
              return (
                <li key={plan.id}>
                  <Button
                    variant="secondary"
                    fullWidth
                    className="text-left"
                    // A plan this version can't read has no screen of its own, only its card in the list.
                    onClick={() => openPlans(progress.status === 'unsupported' ? undefined : plan.id)}
                  >
                    <span className="block font-medium">{planName(plan)}</span>
                    <span className="block text-scripture-muted">{statusLabel(progress)}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        <Button onClick={() => openPlans()}>{plans.length === 0 ? 'Start a plan' : 'Manage plans'}</Button>
      </section>
    </div>
  );
}
