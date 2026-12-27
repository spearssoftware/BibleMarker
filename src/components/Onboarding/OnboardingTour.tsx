/**
 * Onboarding Tour Component
 *
 * Guided tour that highlights key features with a bottom-sheet card
 * that's always visible regardless of screen size.
 */

import { useState, useEffect, useRef, type ReactNode } from 'react';
import { updatePreferences, getPreferences } from '@/lib/database';
import { useStudyStore } from '@/stores/studyStore';
import { useEffectiveMode, useDiscoverHandleOffered } from '@/lib/appMode';
import { useDiscoveryEnabled } from '@/lib/discovery-config';
import type { AppMode } from '@/stores/appModeStore';
import { useDiscoveryPrefsStore } from '@/stores/discoveryPrefsStore';

type TourStepId =
  | 'navigation'
  | 'reading'
  | 'marking'
  | 'discovery'
  | 'toolbar'
  | 'keywords'
  | 'observe'
  | 'analyze'
  | 'reference'
  | 'search'
  | 'settings'
  | 'studies'
  | 'modes';

interface TourStep {
  id: TourStepId;
  title: string;
  description: ReactNode;
  target?: string; // CSS selector for element to highlight
  action?: () => void; // Optional action to perform before showing step
}

const MODE_STEP_IDS: Record<AppMode, readonly TourStepId[]> = {
  read: ['navigation', 'reading', 'marking', 'modes'],
  discover: ['navigation', 'reading', 'marking', 'discovery', 'modes'],
  study: [
    'navigation', 'reading', 'toolbar', 'keywords', 'observe', 'analyze',
    'reference', 'search', 'settings', 'studies', 'modes',
  ],
};

const TOUR_STEPS: Record<TourStepId, TourStep> = {
  navigation: {
    id: 'navigation',
    title: 'Navigation Bar',
    description: 'Use the navigation bar to select translations, books, and chapters. You can view up to 3 translations side-by-side.',
    target: '[data-nav-bar]',
  },
  reading: {
    id: 'reading',
    title: 'Bible Reading',
    description: 'Read Scripture here. Tap or click a verse number to add a note.',
    target: '[data-bible-reader]',
  },
  marking: {
    id: 'marking',
    title: 'Mark as you read',
    description: 'Select a word or phrase to highlight, underline or color it. Choose "every one in this chapter" to mark each place it appears.',
    target: '[data-bible-reader]',
  },
  discovery: {
    id: 'discovery',
    title: 'Discover',
    description: 'Open Discover to see where and when this chapter happens, who is in it, and what others have written about it.',
  },
  toolbar: {
    id: 'toolbar',
    title: 'Marking Toolbar',
    description: 'The toolbar opens Discover, Key Words, Observe, Analyze, and Study Tools. All text marking flows through keywords for consistency across translations. Press 1–4 for quick access to Key Words, Observe, Analyze, and Study Tools.',
    target: '[data-marking-toolbar]',
  },
  keywords: {
    id: 'keywords',
    title: 'Key Words: Keyword, Match, Apply',
    description: (
      <div className="space-y-2.5">
        <p>Three things to know:</p>
        <div>
          <div className="font-medium text-scripture-text">🔑 Keyword</div>
          <p className="ml-5">A word or concept you track. Gets a color and symbol, auto-highlights in every translation.</p>
          <p className="ml-5 italic text-xs">Example: keyword <strong>&ldquo;God&rdquo;</strong> → every &ldquo;God&rdquo; auto-highlights.</p>
        </div>
        <div>
          <div className="font-medium text-scripture-text">➕ Add as a Match</div>
          <p className="ml-5">Adds another word to an existing keyword so it also auto-matches.</p>
          <p className="ml-5 italic text-xs">Example: add <strong>&ldquo;LORD&rdquo;</strong> as a match for &ldquo;God&rdquo; → both highlight everywhere.</p>
        </div>
        <div>
          <div className="font-medium text-scripture-text">🎯 Apply</div>
          <p className="ml-5">Marks just this one occurrence. Does <em>not</em> change what the keyword matches elsewhere.</p>
          <p className="ml-5 italic text-xs">Example: in &ldquo;And <strong>He</strong> spoke…&rdquo; the &ldquo;He&rdquo; means Jesus. Apply the Jesus keyword to that &ldquo;He&rdquo; only. Not every &ldquo;He&rdquo; in the Bible refers to Jesus, so you don&rsquo;t want it as a match.</p>
        </div>
        <p className="text-xs">Open Key Words from the toolbar (✏️ or press 1).</p>
      </div>
    ),
    target: '[data-toolbar-keywords]',
  },
  observe: {
    id: 'observe',
    title: 'Observe',
    description: 'Capture observations from the text. Free-form lists per chapter, plus people, places, and conclusions. Add entries from the selection menu or manage them here. Access from the toolbar (magnifying glass icon or press 2).',
    target: '[data-toolbar-observe]',
  },
  analyze: {
    id: 'analyze',
    title: 'Analyze',
    description: 'Step back and look at the bigger picture: chapter summaries, book overview, themes, timeline, places map, and your interpretation and application notes. Access from the toolbar (chart icon or press 3).',
    target: '[data-toolbar-analyze]',
  },
  reference: {
    id: 'reference',
    title: 'Study Tools',
    description: 'Look up the people, places, and events tied to the current chapter, or search for a word or verse. You also get Strong’s entries, Hebrew/Greek words, and cross-references. Access from the toolbar (book icon).',
    target: '[data-toolbar-reference]',
  },
  search: {
    id: 'search',
    title: 'Search',
    description: 'Search Bible text, notes, and annotations. Press Cmd/Ctrl+F or click the search icon in the navigation bar.',
    target: '[data-nav-search]',
  },
  settings: {
    id: 'settings',
    title: 'Settings',
    description: 'Configure translations, appearance, backup/restore, and more. Open the ⋯ menu in the top bar and choose Settings.',
    target: '[data-nav-more]',
  },
  studies: {
    id: 'studies',
    title: 'Create a Study',
    description: 'Studies let you organize your keywords, notes, and observations around a topic or book. Find them under Settings \u2192 Studies. You can create one now or skip and start reading.',
  },
  modes: {
    id: 'modes',
    title: 'Switch modes',
    description: 'Read, Discover and Study are one tap apart in the top bar.',
    target: '[data-mode-switch]',
  },
};

interface TourLayout {
  handleOffered: boolean;
  discoverPanelClosed: boolean;
  discoveryEnabled: boolean;
}

/** Resolved once per tour: the step list and the `discovery` target follow the mode at launch. */
function buildSteps(mode: AppMode, { handleOffered, discoverPanelClosed, discoveryEnabled }: TourLayout): TourStep[] {
  // On a wide Discover layout the panel is the target. It is open by default
  // and restored a moment after a restart, so only the user's own close
  // (`discoverPanelClosed`) removes the step.
  const hasDiscoverTarget = handleOffered || !discoverPanelClosed;
  return MODE_STEP_IDS[mode]
    .filter(id => id !== 'discovery' || hasDiscoverTarget)
    .map(id => {
      if (id === 'discovery') {
        return handleOffered
          ? {
              ...TOUR_STEPS.discovery,
              description: 'Tap or pull up the handle to see where and when this chapter happens, who is in it, and what others have written about it.',
              // Whichever is on screen: the handle gives way to the open panel.
              target: '[data-discover-handle], [data-discover-panel]',
            }
          : { ...TOUR_STEPS.discovery, target: '[data-discover-panel]' };
      }
      if (id === 'modes' && !discoveryEnabled) {
        return { ...TOUR_STEPS.modes, description: 'Read and Study are one tap apart in the top bar.' };
      }
      return TOUR_STEPS[id];
    });
}

interface OnboardingTourProps {
  onComplete: () => void;
}

export function OnboardingTour({ onComplete }: OnboardingTourProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null);
  const stepRef = useRef<number>(0);
  const [showTour, setShowTour] = useState(true);
  const [newStudyName, setNewStudyName] = useState('');
  const [studyCreated, setStudyCreated] = useState(false);
  const { createStudy, setActiveStudy } = useStudyStore();
  const mode = useEffectiveMode();
  const handleOffered = useDiscoverHandleOffered();
  const discoverPanelClosed = useDiscoveryPrefsStore(state => state.discoverPanelClosed);
  const discoveryEnabled = useDiscoveryEnabled();
  // Computed once on mount so a mode change mid-tour cannot shift the step
  // list underneath the reader.
  const [steps] = useState(() => buildSteps(mode, { handleOffered, discoverPanelClosed, discoveryEnabled }));

  async function handleComplete() {
    setShowTour(false);
    const prefs = await getPreferences();
    await updatePreferences({
      onboarding: {
        ...prefs.onboarding!,
        hasCompletedTour: true,
      },
    });
    onComplete();
  }

  function findAndHighlight() {
    const step = steps[stepRef.current];
    if (!step?.target) {
      setHighlightRect(null);
      return;
    }

    const element = document.querySelector(step.target);
    if (!element) {
      setTimeout(() => {
        if (stepRef.current < steps.length - 1) {
          setCurrentStep(stepRef.current + 1);
        } else {
          void handleComplete();
        }
      }, 500);
      return;
    }

    const rect = element.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setTimeout(() => {
        if (stepRef.current < steps.length - 1) {
          setCurrentStep(stepRef.current + 1);
        } else {
          void handleComplete();
        }
      }, 500);
      return;
    }

    setHighlightRect(rect);
  }

  function updateHighlight() {
    const step = steps[currentStep];
    if (!step?.target) {
      setHighlightRect(null);
      return;
    }

    if (step.action) {
      step.action();
      setTimeout(findAndHighlight, 100);
    } else {
      setTimeout(findAndHighlight, 50);
    }
  }

  useEffect(() => {
    stepRef.current = currentStep;
    void (async () => { updateHighlight(); })();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- updateHighlight is intentional on currentStep only
  }, [currentStep]);

  useEffect(() => {
    if (!showTour) return;

    const handleUpdate = () => findAndHighlight();
    window.addEventListener('scroll', handleUpdate, true);
    window.addEventListener('resize', handleUpdate);

    return () => {
      window.removeEventListener('scroll', handleUpdate, true);
      window.removeEventListener('resize', handleUpdate);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- findAndHighlight intentional on showTour only
  }, [showTour]);

  function handleNext() {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      void handleComplete();
    }
  }

  function handleBack() {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  }

  function handleSkip() {
    void handleComplete();
  }

  async function handleCreateStudy() {
    if (!newStudyName.trim()) return;
    const study = await createStudy(newStudyName.trim());
    await setActiveStudy(study.id);
    setStudyCreated(true);
    setNewStudyName('');
  }

  const step = steps[currentStep];
  const progress = ((currentStep + 1) / steps.length) * 100;

  // Anchor sheet to top when the highlighted element is in the bottom half, bottom otherwise
  const anchorTop = highlightRect
    ? highlightRect.top + highlightRect.height / 2 > window.innerHeight / 2
    : false;

  if (!step || !showTour) {
    return null;
  }

  const sheetContent = (
    <div className="bg-scripture-surface shadow-2xl border border-scripture-overlayBorder max-w-lg mx-auto"
      style={{ borderRadius: anchorTop ? '0 0 1rem 1rem' : '1rem 1rem 0 0' }}
    >
      {/* Progress bar */}
      <div className="px-4 pt-4 pb-2">
        <div className="flex items-center justify-between text-xs text-scripture-muted mb-1">
          <span>Step {currentStep + 1} of {steps.length}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="h-1.5 bg-scripture-overlay rounded-full overflow-hidden">
          <div
            className="h-full bg-scripture-accent transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Content */}
      <div className="px-4 pb-2">
        <h3 className="text-lg font-ui font-semibold text-scripture-text mb-1">
          {step.title}
        </h3>
        <div className="text-sm text-scripture-muted leading-relaxed">
          {step.description}
        </div>

        {/* Studies step: inline create form */}
        {step.id === 'studies' && (
          <div className="mt-3">
            {studyCreated ? (
              <p className="text-sm text-scripture-success font-medium">Study created! You can manage studies in Settings &rarr; Studies.</p>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newStudyName}
                  onChange={(e) => setNewStudyName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleCreateStudy(); }}
                  placeholder="Study name..."
                  className="flex-1 px-3 py-2 text-sm bg-scripture-elevated border border-scripture-border/50 rounded-lg text-scripture-text placeholder:text-scripture-muted focus:outline-none focus:border-scripture-accent"
                />
                <button
                  onClick={handleCreateStudy}
                  disabled={!newStudyName.trim()}
                  className="px-3 py-2 text-sm bg-scripture-accent text-scripture-bg rounded-lg disabled:opacity-40 hover:bg-scripture-accent/90 transition-colors"
                >
                  Create
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex gap-2 px-4 pb-4 pt-2">
        {currentStep < steps.length - 1 && (
          <button
            onClick={handleSkip}
            className="px-3 py-2 text-xs font-ui bg-scripture-surface border border-scripture-overlayBorder
                     text-scripture-text rounded-lg hover:bg-scripture-overlay/50 transition-colors"
          >
            Skip
          </button>
        )}
        <button
          onClick={handleBack}
          disabled={currentStep === 0}
          className="px-3 py-2 text-xs font-ui bg-scripture-surface border border-scripture-overlayBorder
                   text-scripture-text rounded-lg hover:bg-scripture-overlay/50 transition-colors
                   disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-scripture-surface"
        >
          Back
        </button>
        <button
          onClick={handleNext}
          className="flex-1 px-3 py-2 text-xs font-ui bg-scripture-accent text-scripture-bg rounded-lg
                   hover:bg-scripture-accent/90 transition-colors"
        >
          {currentStep === steps.length - 1 ? 'Finish' : 'Next'}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Backdrop with cutout */}
      <div
        className="fixed inset-0 z-[300] bg-scripture-scrim/60 transition-opacity"
        onClick={handleNext}
        style={{
          clipPath: highlightRect
            ? `polygon(
                0% 0%,
                0% 100%,
                ${highlightRect.left}px 100%,
                ${highlightRect.left}px ${highlightRect.top}px,
                ${highlightRect.right}px ${highlightRect.top}px,
                ${highlightRect.right}px ${highlightRect.bottom}px,
                ${highlightRect.left}px ${highlightRect.bottom}px,
                ${highlightRect.left}px 100%,
                100% 100%,
                100% 0%
              )`
            : undefined,
        }}
      />

      {/* Highlight border */}
      {highlightRect && (
        <div
          className="fixed z-[301] pointer-events-none border-2 border-scripture-accent rounded-lg shadow-lg animate-pulse"
          style={{
            top: highlightRect.top - 4,
            left: highlightRect.left - 4,
            width: highlightRect.width + 8,
            height: highlightRect.height + 8,
          }}
        />
      )}

      {/* Sheet card — anchors to top or bottom depending on where the highlight is */}
      <div
        className="fixed z-[302] left-0 right-0 px-4 animate-scale-in"
        style={anchorTop
          ? { top: 0, paddingTop: 'env(safe-area-inset-top, 0px)' }
          : { bottom: 0, paddingBottom: 'env(safe-area-inset-bottom, 16px)' }
        }
      >
        {sheetContent}
      </div>
    </>
  );
}
