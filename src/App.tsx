/**
 * BibleMarker
 *
 * Main application component with SWORD modules and ESV API support.
 */

import { useEffect, useRef, useState } from 'react';
import { useBibleStore } from '@/stores/bibleStore';
import { useAnnotationStore } from '@/stores/annotationStore';
import { useStudyStore } from '@/stores/studyStore';
import { useMultiTranslationStore } from '@/stores/multiTranslationStore';
import { useListStore } from '@/stores/listStore';
import { useKeywordExclusionStore } from '@/stores/keywordExclusionStore';
import { useMarkingPresetStore } from '@/stores/markingPresetStore';
import { usePeopleStore } from '@/stores/peopleStore';
import { usePlaceStore } from '@/stores/placeStore';
import { useTimeStore } from '@/stores/timeStore';
import { useConclusionStore } from '@/stores/conclusionStore';
import { useInterpretationStore } from '@/stores/interpretationStore';
import { useApplicationStore } from '@/stores/applicationStore';
import { useEntityNoteStore } from '@/stores/entityNoteStore';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import { isMarkingStyle } from '@/types';
import { NavigationBar } from '@/components/BibleReader';
import { MultiTranslationView } from '@/components/BibleReader/MultiTranslationView';
import { Toolbar } from '@/components/MarkingToolbar';
import { SplitLayout, PanelContainer } from '@/components/SplitLayout';
import { useLayoutOrientation } from '@/hooks/useLayoutOrientation';
import { useCountDaysUsed } from '@/hooks/useCountDaysUsed';
import { useDiscoverDefaultPanel } from '@/hooks/useDiscoverDefaultPanel';
import { PlanPage } from '@/components/ReadingPlans';
import { ErrorDisplay } from '@/components/ErrorDisplay';
import { WelcomeScreen, TranslationLibrary, OnboardingTour } from '@/components/Onboarding';
import { loadSampleData } from '@/lib/sampleData';
import { getPreferences, initDatabase } from '@/lib/database';
import { loadApiConfigs } from '@/lib/bible-api';
import { initTheme } from '@/lib/theme';
import { hydrateTextSettings } from '@/lib/textSettings';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useVirtualKeyboard } from '@/hooks/useVirtualKeyboard';
import { autoBackupService } from '@/lib/autoBackup';
import { getDebugFlags } from '@/lib/debug';
import { useUndoToastStore } from '@/stores/undoToastStore';
import { UndoToast, ToastHost, ConfirmDialogHost } from '@/components/shared';
import { initializeSync, shutdownSync } from '@/lib/sync';
import { useFeatureFlagsStore } from '@/stores/featureFlagsStore';
import { checkForUpdateIfDue, fetchWhatsNew, fetchWhatsNewForced } from '@/lib/updateCheck';
import { isCapacitor, isTauri } from '@/lib/platform';
import { UpdateBanner, WhatsNewModal, ModesBanner } from '@/components/shared';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { seedAppMode } from '@/lib/modeSeed';
import { useAppModeStore, APP_MODES } from '@/stores/appModeStore';
import { panelFillsPage, usePanelStore } from '@/stores/panelStore';
import { switchMode, usePlanPageShowing } from '@/lib/appMode';
import { usePlanPageStore } from '@/stores/planPageStore';
import { useChromeHold } from '@/stores/chromeStore';
import { initTelemetry, shutdownTelemetry } from '@/lib/telemetry';

function handleModeShortcut(index: number) {
  const mode = APP_MODES[index];
  if (mode) switchMode(mode);
}

function dismissModesBanner() {
  useAppModeStore.getState().setModesBannerPending(false);
}

// Re-hydrate preferences from the DB and seed the app mode on a device that
// has none. Shared by the initial mount load and the post-sync refresh
// (`syncDataChanged`), which both need the same sequence. Returns the loaded
// prefs since the mount site also reads fields off them afterward. `seed` is
// false while the Welcome screen is showing, so synced preferences cannot
// assign a mode to a new user before they choose one.
async function hydratePreferences(seed = true) {
  const prefs = await getPreferences();
  usePreferencesStore.getState().hydrate(prefs);
  if (seed) await seedAppMode(prefs);
  return prefs;
}

function GlobalUndoToast() {
  const { message, onUndo, dismiss } = useUndoToastStore();
  if (!message || !onUndo) return null;
  return (
    <UndoToast
      message={message}
      onUndo={() => { onUndo(); dismiss(); }}
      onDismiss={dismiss}
    />
  );
}

export default function App() {
  const { setChapter, currentBook, currentChapter, currentModuleId, setLoading, setError } = useBibleStore();

  const { setCurrentModule } = useBibleStore();
  const { setSymbolOpacity, setSymbolSize, setSymbolPosition, setDefaultMultiWordMarking } = useAnnotationStore();
  const { loadStudies } = useStudyStore();
  const { loadActiveView } = useMultiTranslationStore();
  const { loadLists } = useListStore();
  const { loadExclusions } = useKeywordExclusionStore();
  
  // Onboarding state
  const [showWelcome, setShowWelcome] = useState(false);
  const [showTranslationLibrary, setShowTranslationLibrary] = useState(false);
  const [showTour, setShowTour] = useState(false);
  const [pendingTour, setPendingTour] = useState(false);
  const [isCheckingOnboarding, setIsCheckingOnboarding] = useState(true);
  const showWelcomeRef = useRef(showWelcome);
  useEffect(() => {
    showWelcomeRef.current = showWelcome;
  }, [showWelcome]);

  // Update check: show banner when new version available (respects checkForUpdates pref, 24h throttle)
  const [updateAvailable, setUpdateAvailable] = useState<{ version: string; url: string } | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);

  // What's New popup: shown once after updating to a new version
  const [whatsNew, setWhatsNew] = useState<{ version: string; notes: string[] } | null>(null);

  // Modes banner: shown once after an existing user is assigned a mode.
  const modesBannerPending = useAppModeStore(state => state.modesBannerPending);

  // The top bar stays shown while a banner or onboarding screen is up.
  const updateBanner = updateAvailable && !updateBannerDismissed ? (
    <UpdateBanner
      version={updateAvailable.version}
      url={updateAvailable.url}
      onDismiss={() => setUpdateBannerDismissed(true)}
    />
  ) : null;
  const onboardingShowing = showWelcome || showTranslationLibrary || showTour;
  const modesBannerShowing = modesBannerPending && !onboardingShowing;
  const onPlanPage = usePlanPageShowing();
  const readerCovered = usePanelStore(panelFillsPage);
  const planPageVisit = usePlanPageStore(state => state.visit);
  useChromeHold('banner', updateBanner !== null || modesBannerShowing);
  useChromeHold('onboarding', onboardingShowing);

  // Initialize theme on mount (before other initialization)
  useEffect(() => {
    initTheme();
  }, []);

  // Set up keyboard shortcuts for navigation (arrow keys, J/K)
  useKeyboardShortcuts({
    enabled: !isCheckingOnboarding && !onboardingShowing,
    onModeShortcut: handleModeShortcut,
    chapterKeys: !onPlanPage && !readerCovered,
  });

  // Handle iOS virtual keyboard avoidance
  useVirtualKeyboard();

  // Detect layout orientation for split-view panel
  useLayoutOrientation();
  useDiscoverDefaultPanel();

  // The review prompt waits until the app has been used on enough days.
  useCountDaysUsed();

  // Critical path: DB init + preferences + active view (needed for first render)
  useEffect(() => {
    async function loadPrefs() {
      try {
        // Ensure database is initialized (schema migrations) before any queries
        await initDatabase();
        const prefs = await hydratePreferences();
        hydrateTextSettings(prefs);
        if (typeof prefs.symbolOpacity === 'number') {
          setSymbolOpacity(prefs.symbolOpacity);
        }
        if (typeof prefs.symbolSize === 'number') {
          setSymbolSize(prefs.symbolSize);
        }
        if (prefs.symbolPosition === 'above' || prefs.symbolPosition === 'behind') {
          setSymbolPosition(prefs.symbolPosition);
        }
        if (isMarkingStyle(prefs.defaultMultiWordMarking)) {
          setDefaultMultiWordMarking(prefs.defaultMultiWordMarking);
        }

        // Check onboarding state. Welcome runs once for new users; the
        // Translation Library runs once for everyone (new users after Welcome,
        // existing users on first launch after upgrade).
        if (!prefs.onboarding?.hasSeenWelcome) {
          setShowWelcome(true);
        } else if (!prefs.onboarding?.hasSeenTranslationLibrary) {
          setShowTranslationLibrary(true);
        }
        setIsCheckingOnboarding(false);
        // Load exclusions after DB is ready (needs v6 schema)
        loadExclusions();
        useReadingPlanStore.getState().loadPlans().catch((err) => console.error('Error loading reading plans:', err));
      } catch (err) {
        console.error('Error loading preferences:', err);
        setIsCheckingOnboarding(false);
      }
    }
    loadPrefs();
    
    // Active view is needed for first render
    loadActiveView();
  }, [setSymbolOpacity, setSymbolSize, setSymbolPosition, setDefaultMultiWordMarking, loadActiveView, loadExclusions]);

  // Deferred initialization: non-critical work after first render
  useEffect(() => {
    const id = setTimeout(() => {
      loadStudies();
      loadLists();
      getDebugFlags();
      autoBackupService.start();
      initTelemetry();

      // Fetch remote feature flags first, then start sync. initSyncEngine()
      // reads flag values from the SQLite cache, so the remote fetch must
      // complete (or time out) before sync starts — otherwise it always reads
      // the previous run's cached value. loadFlags() has a 5s network timeout
      // and never throws, so this delay is bounded and safe. The .catch is
      // insurance: a future throw in loadFlags must not wedge sync startup.
      const startSync = () =>
        initializeSync().catch(err => {
          console.error('[App] Failed to initialize sync:', err);
        });
      useFeatureFlagsStore.getState().loadFlags().then(startSync, startSync);

      if (!isCapacitor()) {
        checkForUpdateIfDue().then(result => {
          if (result) {
            setUpdateAvailable({ version: result.version, url: result.url });
          }
        });
      }

      fetchWhatsNew().then(result => {
        if (result) setWhatsNew(result);
      });
    }, 0);

    return () => {
      clearTimeout(id);
      autoBackupService.stop();
      shutdownSync().catch(() => {});
      shutdownTelemetry().catch(() => {});
    };
  }, [loadStudies, loadLists]);

  // Listen for restart onboarding event
  useEffect(() => {
    let tourTimer: ReturnType<typeof setTimeout> | undefined;
    const handleRestartOnboarding = () => {
      clearTimeout(tourTimer);
      setShowTour(false);
      // Wait for the Settings panel to close before the tour measures its targets.
      tourTimer = setTimeout(() => setShowTour(true), 300);
    };

    const handleShowWhatsNew = async () => {
      const result = await fetchWhatsNewForced();
      if (result) setWhatsNew(result);
    };

    window.addEventListener('restartOnboarding', handleRestartOnboarding);
    window.addEventListener('showWhatsNew', handleShowWhatsNew);
    return () => {
      clearTimeout(tourTimer);
      window.removeEventListener('restartOnboarding', handleRestartOnboarding);
      window.removeEventListener('showWhatsNew', handleShowWhatsNew);
    };
  }, []);

  // When sync applies remote changes, refresh UI and re-load API configs
  // (API keys may have synced from another device but loadApiConfigs ran before sync completed)
  useEffect(() => {
    const handleSyncDataChanged = async () => {
      const { loadApiConfigs } = await import('@/lib/bible-api');
      await loadApiConfigs();
      window.dispatchEvent(new Event('translationsUpdated'));
      window.dispatchEvent(new CustomEvent('annotationsUpdated'));
      loadStudies();
      loadLists();
      loadActiveView();
      // Pulled changes land in the DB but not the in-memory stores the reader and
      // panels render from, so reload those too — otherwise synced keywords,
      // entities, and observations only appear after an app restart.
      await Promise.all([
        useMarkingPresetStore.getState().loadPresets(),
        useKeywordExclusionStore.getState().loadExclusions(),
        usePeopleStore.getState().loadPeople(),
        usePlaceStore.getState().loadPlaces(),
        useTimeStore.getState().loadTimeExpressions(),
        useConclusionStore.getState().loadConclusions(),
        useInterpretationStore.getState().loadInterpretations(),
        useApplicationStore.getState().loadApplications(),
        useEntityNoteStore.getState().loadNotes(),
        useReadingPlanStore.getState().loadPlans(),
      ]);
      // A sync pull may have changed the preferences row, so re-read and
      // re-hydrate it. The mode is seeded at startup; once one is stored the
      // seed call inside this is a no-op for the mode.
      await hydratePreferences(!showWelcomeRef.current);
    };
    window.addEventListener('syncDataChanged', handleSyncDataChanged);
    return () => window.removeEventListener('syncDataChanged', handleSyncDataChanged);
  }, [loadStudies, loadLists, loadActiveView]);

  // Load API configs + sample data in parallel, initialize module ID if needed
  useEffect(() => {
    async function init() {
      try {
        // Ensure DB is ready before API config / sample data access
        await initDatabase();
        
        // Load API configs and sample data in parallel (independent operations)
        await Promise.all([
          loadApiConfigs(),
          loadSampleData(),
        ]);

        // Initialize gnosis in local mode if no API key was configured
        const { isGnosisAvailable, initGnosis } = await import('@/lib/gnosis');
        if (!isGnosisAvailable()) {
          await initGnosis({ mode: 'local' }).catch(err => {
            console.warn('[App] Gnosis local init failed (expected in dev):', err);
          });
        }
        
        // Check if current module ID is valid, if not reset to default
        // Don't load chapter here - let the second useEffect handle it
        const { currentModuleId: existingModuleId } = useBibleStore.getState();
        const { activeView } = useMultiTranslationStore.getState();
        
        const needsModule = !existingModuleId || existingModuleId.includes('undefined') || existingModuleId.trim() === '';
        const hasActiveTranslations = activeView && activeView.translationIds.length > 0;
        
        if (needsModule) {
          if (hasActiveTranslations) {
            // Active view has translations (e.g. synced from iCloud) but currentModuleId
            // is not set (fresh localStorage). Use the first translation from the view.
            setCurrentModule(activeView.translationIds[0]);
          } else {
            // No translation anywhere — set up a default
            const prefs = await getPreferences();
            const defaultTranslation = prefs.defaultTranslation;

            if (defaultTranslation) {
              setCurrentModule(defaultTranslation);
              const { addTranslation } = useMultiTranslationStore.getState();
              await addTranslation(defaultTranslation);
            } else {
              // Use first installed SWORD module, or sword-KJV as fallback
              const { getAllTranslations: getAll } = await import('@/lib/bible-api');
              const available = await getAll();
              const firstSword = available.find(t => t.provider === 'sword');
              const fallback = firstSword?.id || 'sword-KJV';
              setCurrentModule(fallback);
              const { addTranslation } = useMultiTranslationStore.getState();
              await addTranslation(fallback);
            }
          }
        }
      } catch (err) {
        console.error('[App] Error during initialization:', err);
        setError(err instanceof Error ? err.message : 'Failed to initialize');
      }
    }
    init();
  }, [setCurrentModule, setError]);

  // Load chapter when location or module changes
  useEffect(() => {
    // A slow load must not replace the chapter the reader has since moved to.
    let current = true;
    async function load() {
      if (!currentModuleId) {
        return; // Don't load if no module selected
      }
      setLoading(true);
      setError(null);
      // Clear chapter immediately to show loading state
      setChapter(null);
      try {
        const chapter = await loadChapter(currentModuleId, currentBook, currentChapter);
        if (current) setChapter(chapter);
      } catch (err) {
        if (!current) return;
        console.error('[App] Error loading chapter:', err);
        setError(err instanceof Error ? err.message : 'Failed to load');
        setLoading(false);
      }
    }
    load();
    return () => { current = false; };
  }, [currentBook, currentChapter, currentModuleId, setChapter, setLoading, setError]);

  return (
    <div className="h-[100dvh] overflow-hidden bg-scripture-bg text-scripture-text flex flex-col">
      {/* Global error display */}
      <ErrorDisplay />

      {/* Top navigation. The banners ride with it so they never end up under it. */}
      <NavigationBar
        banners={
          <>
            {/* Below the nav to avoid the iOS status bar. On Tauri the update prompt is a modal, which must stay outside the bar. */}
            {!isTauri() && updateBanner}

            {/* Modes banner: one-shot, shown once onboarding overlays resolve */}
            {modesBannerShowing && <ModesBanner onDismiss={dismissModesBanner} />}
          </>
        }
      />

      {isTauri() && updateBanner}

      {/* Main reading area with split panel */}
      <SplitLayout panel={<PanelContainer />}>
        {/* The text stays laid out under the plan page, so its scroll position survives the visit. */}
        <div className={`flex-1 min-h-0 flex flex-col ${onPlanPage ? 'invisible' : ''}`} inert={onPlanPage}>
          <MultiTranslationView />
        </div>
        {onPlanPage && <PlanPage key={planPageVisit} />}
      </SplitLayout>

      {/* Bottom tab bar */}
      <Toolbar />

      {/* Undo toast */}
      <GlobalUndoToast />

      {/* Global toasts + confirm dialogs */}
      <ToastHost />
      <ConfirmDialogHost />

      {/* Onboarding */}
      {!isCheckingOnboarding && showWelcome && (
        <WelcomeScreen
          onComplete={() => {
            setShowWelcome(false);
            setShowTranslationLibrary(true);
          }}
          onStartTour={() => {
            setShowWelcome(false);
            setPendingTour(true);
            setShowTranslationLibrary(true);
          }}
        />
      )}

      {showTranslationLibrary && (
        <TranslationLibrary
          onContinue={() => {
            setShowTranslationLibrary(false);
            if (pendingTour) {
              setPendingTour(false);
              setTimeout(() => setShowTour(true), 300);
            }
          }}
        />
      )}

      {showTour && (
        <OnboardingTour
          onComplete={() => setShowTour(false)}
        />
      )}

      {whatsNew && !showWelcome && !showTour && (
        <WhatsNewModal
          version={whatsNew.version}
          notes={whatsNew.notes}
          onDismiss={() => setWhatsNew(null)}
        />
      )}
    </div>
  );
}

const FALLBACK_TRANSLATION = 'sword-KJV';

// Load chapter from SWORD module or ESV API
async function loadChapter(moduleId: string, book: string, chapter: number) {
  const { fetchChapter } = await import('@/lib/bible-api');

  try {
    const chapterData = await fetchChapter(moduleId, book, chapter);
    return chapterData;
  } catch (error) {
    console.error(`Failed to load ${moduleId} ${book} ${chapter}:`, error);

    // Try fallback (SWORD KJV if downloaded)
    if (moduleId !== FALLBACK_TRANSLATION) {
      try {
        const { isModuleDownloaded } = await import('@/lib/bible-api/sword');
        if (await isModuleDownloaded(FALLBACK_TRANSLATION)) {
          const fallback = await fetchChapter(FALLBACK_TRANSLATION, book, chapter);
          console.warn(`[App] Using ${FALLBACK_TRANSLATION} fallback for ${moduleId} ${book} ${chapter}`);
          return fallback;
        }
      } catch {
        // Fallback also failed
      }
    }

    return { book, chapter, verses: [] };
  }
}
