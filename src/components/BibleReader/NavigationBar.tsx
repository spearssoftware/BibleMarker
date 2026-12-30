/**
 * Navigation Bar Component
 * 
 * Translation, book and chapter selection, with prev/next navigation.
 */

import { useState, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useBibleStore } from '@/stores/bibleStore';
import { getBookById } from '@/types';
import { getAllTranslations, type ApiTranslation } from '@/lib/bible-api';
import { getPreferences } from '@/lib/database';
import { useReadingPositionStore } from '@/stores/readingPositionStore';
import { useMultiTranslationStore } from '@/stores/multiTranslationStore';
import { Search } from '@/components/Search';
import { TranslationPicker, UnifiedPicker } from './pickers';
import { ExportPopover } from './ExportPopover';
import { ModeSwitch } from './ModeSwitch';
import { TextOptionsPanel } from './TextOptionsPanel';
import { usePanelStore } from '@/stores/panelStore';
import { useReadingPlanStore } from '@/stores/readingPlanStore';
import { SwitchTrack, ToolbarPopover } from '@/components/shared';
import { SyncDetailsPanel } from '@/components/shared/SyncStatusIndicator';
import { useSyncStatus, getStatusColorClass } from '@/hooks/useSyncStatus';
import { getSyncStatusIcon, getSyncStatusMessage } from '@/lib/sync';
import { toast } from '@/stores/toastStore';
import { useChromeHold, useChromeStore, useTopBarHidden } from '@/stores/chromeStore';
import { topBarCanHide, useEffectiveMode } from '@/lib/appMode';

interface NavigationBarProps {
  /** Strips shown directly under the bar (update, modes). They move with it. */
  banners?: ReactNode;
}

export function NavigationBar({ banners }: NavigationBarProps) {
  const {
    currentBook,
    currentChapter,
    setLocation,
    setNavSelectedVerse,
    setCurrentModule,
    goBack,
    canGoBack,
  } = useBibleStore();

  const [showBookPicker, setShowBookPicker] = useState(false);
  const [showChapterPicker, setShowChapterPicker] = useState(false);
  const [showTranslationPicker, setShowTranslationPicker] = useState(false);
  const [showVersePicker, setShowVersePicker] = useState(false);
  const [showUnifiedPicker, setShowUnifiedPicker] = useState(false);
  const [showExportPopover, setShowExportPopover] = useState(false);
  const [showOverflowMenu, setShowOverflowMenu] = useState(false);
  const [showModeMenu, setShowModeMenu] = useState(false);
  const [showTextOptions, setShowTextOptions] = useState(false);
  const wide = usePanelStore(s => s.orientation === 'horizontal');
  const [showSyncPanel, setShowSyncPanel] = useState(false);
  const hasPlans = useReadingPlanStore(s => s.plans.length > 0);
  const promptEnabled = useReadingPlanStore(s => s.promptEnabled);

  // Sync status now lives in the overflow menu (keeps the top bar uncluttered).
  const { status: syncStatus, isSyncing, handleSync } = useSyncStatus();
  const syncAvailable = !!syncStatus && syncStatus.state !== 'disabled';

  // Create refs for trigger buttons
  const translationButtonRef = useRef<HTMLButtonElement>(null);
  const referenceButtonRef = useRef<HTMLButtonElement>(null);
  const overflowButtonRef = useRef<HTMLButtonElement>(null);
  const textOptionsButtonRef = useRef<HTMLButtonElement>(null);

  // Lock scroll when any picker is open (but not for dropdowns - they use lockScroll: false in useModal)
  const anyPickerOpen = showBookPicker || showChapterPicker || showVersePicker || showTranslationPicker || showUnifiedPicker || showExportPopover || showOverflowMenu || showModeMenu || showTextOptions || showSyncPanel;
  // Note: Individual pickers use useModal with lockScroll: false, so scroll locking here is optional
  // Keeping this commented for now as dropdowns shouldn't lock scroll
  // useScrollLock(anyPickerOpen);
  const [showSearch, setShowSearch] = useState(false);
  useChromeHold('nav', anyPickerOpen || showSearch);

  // In Read the bar overlays the text and slides away; elsewhere it is an
  // ordinary row. Popovers are siblings of the wrapper because a transform
  // would make it their containing block; holds keep them closed while hidden.
  const overlays = topBarCanHide(useEffectiveMode());
  const hidden = useTopBarHidden();
  const reveal = useChromeStore(s => s.reveal);
  const chromeRef = useRef<HTMLDivElement>(null);
  // The reader and side panel read the bar's height from CSS variables, so a
  // hide or show restyles them without re-rendering any verse.
  const heightRef = useRef('0px');
  const hiddenRef = useRef(false);
  useLayoutEffect(() => {
    const el = chromeRef.current;
    const root = document.documentElement;
    if (!overlays || !el) return;
    const publish = () => {
      // offsetHeight ignores the slide transform.
      heightRef.current = `${el.offsetHeight}px`;
      root.style.setProperty('--top-chrome-inset', heightRef.current);
      // A shown bar's offset is its height, so it follows a resize.
      if (!hiddenRef.current) root.style.setProperty('--top-chrome-offset', heightRef.current);
    };
    publish();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(publish) : null;
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      root.style.removeProperty('--top-chrome-inset');
      root.style.removeProperty('--top-chrome-offset');
    };
  }, [overlays]);
  useLayoutEffect(() => {
    if (!overlays) return;
    hiddenRef.current = hidden;
    document.documentElement.style.setProperty(
      '--top-chrome-offset',
      hidden ? 'env(safe-area-inset-top, 0px)' : heightRef.current,
    );
  }, [overlays, hidden]);
  // A hidden bar must not keep focus: Space or Enter would activate an invisible control.
  useEffect(() => {
    const active = document.activeElement;
    if (hidden && active instanceof HTMLElement && chromeRef.current?.contains(active)) active.blur();
  }, [hidden]);

  const [translations, setTranslations] = useState<ApiTranslation[]>([]);
  const currentVerse = useReadingPositionStore((s) => s.currentVerse);
  
  const { activeView, loadActiveView, addTranslation, removeTranslation } = useMultiTranslationStore();
  const chaptersByTranslation = useMultiTranslationStore((s) => s.chaptersByTranslation);
  const fallbackChapter = useBibleStore((s) => s.chapter);

  const primaryTranslationId = useMemo(() => {
    const ids = activeView?.translationIds;
    if (!ids || ids.length === 0) return useBibleStore.getState().currentModuleId;
    return ids[0];
  }, [activeView?.translationIds]);

  const exportTranslation = useMemo(
    () => translations.find((t) => t.id === primaryTranslationId) ?? null,
    [translations, primaryTranslationId],
  );

  const exportChapter = useMemo(() => {
    if (!primaryTranslationId) return null;
    const fromMulti = chaptersByTranslation[primaryTranslationId];
    if (fromMulti && fromMulti.book === currentBook && fromMulti.chapter === currentChapter) {
      return fromMulti;
    }
    if (fallbackChapter && fallbackChapter.book === currentBook && fallbackChapter.chapter === currentChapter) {
      return fallbackChapter;
    }
    return null;
  }, [chaptersByTranslation, primaryTranslationId, fallbackChapter, currentBook, currentChapter]);

  const bookInfo = getBookById(currentBook);
  
  // Translation abbreviation(s) for the chip. With multiple translations
  // selected, join their abbreviations (e.g. "NASB+ESV") rather than showing a
  // bare count; the chip truncates if it gets long.
  const translationAbbrev = useMemo(() => {
    if (!activeView || activeView.translationIds.length === 0) return 'Select';
    return activeView.translationIds
      .map((id) => {
        const trans = translations.find(t => t.id === id);
        return trans?.abbreviation || trans?.id?.toUpperCase() || 'Bible';
      })
      .join('+');
  }, [activeView, translations]);
  
  // Hold the displayed verse steady while a picker is open.
  useEffect(() => {
    useReadingPositionStore.getState().setVerseTrackingPaused(showUnifiedPicker || showTranslationPicker);
  }, [showUnifiedPicker, showTranslationPicker]);
  useEffect(() => () => useReadingPositionStore.getState().setVerseTrackingPaused(false), []);

  // Load translations on mount and when translations are updated
  useEffect(() => {
    async function loadTranslations() {
      const available = await getAllTranslations();
      const prefs = await getPreferences();
      const langFilter = prefs.translationLanguageFilter;
      if (langFilter && langFilter.length > 0) {
        setTranslations(available.filter(t => langFilter.includes(t.language ?? 'en')));
      } else {
        setTranslations(available);
      }
    }
    loadTranslations();
    loadActiveView();
    
    // Reload translations when window regains focus (user might have configured API keys in another tab)
    const handleFocus = () => {
      loadTranslations();
    };
    
    // Reload translations when ModuleManager updates them
    const handleTranslationsUpdated = () => {
      loadTranslations();
    };
    
    // Close pickers when clicking on verse text
    const handleClosePickers = () => {
      setShowTranslationPicker(false);
      setShowBookPicker(false);
      setShowChapterPicker(false);
      setShowVersePicker(false);
      setShowUnifiedPicker(false);
      setShowOverflowMenu(false);
      setShowModeMenu(false);
      setShowTextOptions(false);
    };

    // Keyboard shortcut for search (Cmd/Ctrl+F)
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
        e.preventDefault();
        useChromeStore.getState().reveal();
        setShowSearch(true);
      }
    };
    
    window.addEventListener('focus', handleFocus);
    window.addEventListener('translationsUpdated', handleTranslationsUpdated);
    window.addEventListener('closePickers', handleClosePickers);
    window.addEventListener('keydown', handleKeyDown);
    
    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('translationsUpdated', handleTranslationsUpdated);
      window.removeEventListener('closePickers', handleClosePickers);
      window.removeEventListener('keydown', handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount - loadActiveView is stable from zustand

  const closeAllPanels = () => {
    setShowTranslationPicker(false);
    setShowBookPicker(false);
    setShowChapterPicker(false);
    setShowVersePicker(false);
    setShowUnifiedPicker(false);
    setShowOverflowMenu(false);
    setShowModeMenu(false);
    setShowTextOptions(false);
    setShowExportPopover(false);
    setShowSyncPanel(false);
    setShowSearch(false);
  };

  const openSearch = () => { closeAllPanels(); setShowSearch(true); };
  const openExport = () => { closeAllPanels(); setShowExportPopover(true); };
  // Toggle one panel closed/open, closing every other panel first.
  const togglePanel = (isOpen: boolean, setOpen: (v: boolean) => void) => {
    closeAllPanels();
    setOpen(!isOpen);
  };

  return (
    <>
      {overlays && (
        <div aria-hidden className="fixed inset-x-0 top-0 h-safe-top bg-scripture-bg z-[44] pointer-events-none" />
      )}
      <div
        ref={chromeRef}
        data-top-chrome
        data-hidden={hidden || undefined}
        onFocus={reveal}
        onClickCapture={reveal}
        className={overlays
          ? 'fixed inset-x-0 top-0 z-[45] motion-safe:transition-transform motion-safe:duration-200 motion-reduce:transition-none'
          : undefined}
        style={hidden ? { transform: 'translateY(-100%)' } : undefined}
      >
      {/* Focus outlines on nav buttons are suppressed while a picker/search is
          open via the [data-modal-open] rule in index.css (kept out of a runtime
          <style> so it carries the CSP nonce). */}
      <nav className="navigation-bar bg-scripture-surface/80 backdrop-blur-md shadow-sm sticky top-0 z-[45]
                      pt-safe-top pl-safe-left pr-safe-right" data-nav-bar
           data-modal-open={anyPickerOpen || showSearch ? '' : undefined}
           role="navigation" aria-label="Bible navigation">
        <div className="max-w-4xl mx-auto px-2 sm:px-4 py-2.5 flex items-center justify-between gap-2">
        {/* Left: prev chapter, sync status, back, and the location + translation chips */}
        <div className="flex items-center gap-1 sm:gap-2 min-w-0">

          {/* Search */}
          <button
            data-nav-search
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openSearch();
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className={`p-2 rounded-lg transition-all duration-200 touch-target select-none flex-shrink-0
                       ${showSearch
                         ? 'bg-scripture-accent text-scripture-bg shadow-md'
                         : 'hover:bg-scripture-elevated'}`}
            aria-label="Search (Cmd/Ctrl+F)"
            title="Search (Cmd/Ctrl+F)"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>

          {/* Back button (visible when there's navigation history) */}
          {canGoBack() && (
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                goBack();
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              className="p-2 rounded-lg hover:bg-scripture-elevated transition-all duration-200 touch-target
                         select-none text-scripture-accent flex-shrink-0"
              aria-label="Go back"
              title="Go back"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
              </svg>
            </button>
          )}

        </div>

        {/* Center: location + translation chips, centered between the side clusters */}
        <div className="flex-1 flex items-center justify-center gap-1 sm:gap-2 min-w-0">
          {/* Translation chip (abbreviation) */}
          <button
            ref={translationButtonRef}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              togglePanel(showTranslationPicker, setShowTranslationPicker);
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className={`px-2 sm:px-3 py-2 rounded-lg font-ui font-semibold text-sm transition-all duration-200
                       border border-scripture-border/30 touch-target h-[36px] flex items-center justify-center gap-1.5
                       select-none min-w-0 max-w-[24vw] sm:max-w-[10rem]
                       ${showTranslationPicker
                         ? 'bg-scripture-accent text-scripture-bg shadow-md'
                         : 'hover:bg-scripture-elevated hover:border-scripture-border/50'}`}
            aria-label={activeView && activeView.translationIds.length > 0
              ? `${activeView.translationIds.length} translation${activeView.translationIds.length !== 1 ? 's' : ''} selected. Click to change translations.`
              : 'Select translation'}
            aria-expanded={showTranslationPicker}
            aria-haspopup="dialog"
          >
            <span className="truncate">{translationAbbrev}</span>
          </button>

          {/* Location chip (Book Chapter) */}
          <button
            ref={referenceButtonRef}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              togglePanel(showUnifiedPicker, setShowUnifiedPicker);
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className={`px-2 sm:px-4 py-2 rounded-lg font-ui font-semibold text-sm transition-all duration-200
                       border border-scripture-border/30 touch-target h-[36px] flex items-center justify-center gap-1
                       select-none min-w-0
                       ${showUnifiedPicker
                         ? 'bg-scripture-accent text-scripture-bg shadow-md'
                         : 'hover:bg-scripture-elevated hover:border-scripture-border/50'}`}
            aria-label={`Current location: ${bookInfo?.name || currentBook} ${currentChapter}:${currentVerse || 1}. Click to navigate.`}
            aria-expanded={showUnifiedPicker}
            aria-haspopup="dialog"
          >
            <span className="truncate">{bookInfo?.name || currentBook} {currentChapter}</span>
            <svg className="w-3.5 h-3.5 flex-shrink-0 opacity-60" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>

        {/* Right: overflow menu and next chapter (sync moved into the overflow menu) */}
        <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
          {wide && (
            <button
              ref={textOptionsButtonRef}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                togglePanel(showTextOptions, setShowTextOptions);
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              className={`px-3 py-2 rounded-lg font-ui font-semibold text-lg transition-all duration-200
                         border border-scripture-border/30 touch-target h-[36px] flex items-center justify-center
                         select-none mr-2
                         ${showTextOptions
                           ? 'bg-scripture-accent text-scripture-bg shadow-md'
                           : 'hover:bg-scripture-elevated hover:border-scripture-border/50'}`}
              aria-label="Text options"
              aria-haspopup="dialog"
              aria-expanded={showTextOptions}
            >
              Aa
            </button>
          )}
          <ModeSwitch
            menuOpen={showModeMenu}
            onMenuOpenChange={(open) => {
              closeAllPanels();
              setShowModeMenu(open);
            }}
          />

          {/* Overflow menu — secondary actions (sync, export, future items) */}
          <button
            ref={overflowButtonRef}
            data-nav-more
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              togglePanel(showOverflowMenu, setShowOverflowMenu);
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className={`p-2 rounded-lg transition-all duration-200 touch-target select-none
                       ${showOverflowMenu
                         ? 'bg-scripture-accent text-scripture-bg shadow-md'
                         : 'hover:bg-scripture-elevated'}`}
            aria-label="More actions"
            aria-haspopup="menu"
            aria-expanded={showOverflowMenu}
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </svg>
          </button>

        </div>
      </div>

      </nav>
      {/* The banners are tinted, not solid, and in Read the text scrolls beneath them. */}
      <div className="bg-scripture-bg">{banners}</div>
      </div>

      {/* Search Modal - rendered outside nav to escape backdrop-blur stacking context */}
      {showSearch && (
        <Search
          onClose={() => setShowSearch(false)}
          onNavigate={(book, chapter, verse) => {
            setLocation(book, chapter);
            setShowSearch(false);
            // Highlight verse and scroll (like UnifiedPicker) - set after setLocation since it clears navSelectedVerse
            if (verse) {
              setNavSelectedVerse(verse);
              setTimeout(() => setNavSelectedVerse(null), 3000);
              setTimeout(() => {
                const verseElement = document.querySelector(`[data-verse="${verse}"]`);
                if (verseElement) {
                  verseElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
              }, 100);
            }
          }}
        />
      )}

      {/* TranslationPicker - rendered outside nav to escape backdrop-blur stacking context */}
      {showTranslationPicker && (
        <TranslationPicker
          triggerRef={translationButtonRef}
          translations={translations}
          activeView={activeView}
          onSelect={async (translationId) => {
            if (translationId && !translationId.includes('undefined')) {
              // Always use multi-translation mode: add/remove from multi-translation view
              if (activeView && activeView.translationIds.includes(translationId)) {
                // Already selected - remove it
                await removeTranslation(translationId);
              } else {
                // Check if we've reached the limit
                if (activeView && activeView.translationIds.length >= 3) {
                  toast.error('Maximum of 3 translations allowed. Remove one first.');
                  return;
                }
                // Add to multi-translation view
                await addTranslation(translationId);
                // Also set as current module for backward compatibility
                setCurrentModule(translationId);
                
                // Track as recent translation
                try {
                  const prefs = await getPreferences();
                  const recent = prefs.recentTranslations || [];
                  // Remove if already exists, then add to front
                  const updatedRecent = [translationId, ...recent.filter(id => id !== translationId)].slice(0, 10);
                  const { updatePreferences } = await import('@/lib/database');
                  await updatePreferences({ recentTranslations: updatedRecent });
                } catch (error) {
                  console.error('Failed to update recent translations:', error);
                }
              }
            } else {
              console.error('[NavigationBar] Invalid translation ID:', translationId);
            }
          }}
          onClose={() => setShowTranslationPicker(false)}
        />
      )}

      {/* UnifiedPicker - rendered outside nav to escape backdrop-blur stacking context */}
      {showUnifiedPicker && (
        <UnifiedPicker
          triggerRef={referenceButtonRef}
          currentBook={currentBook}
          currentChapter={currentChapter}
          currentVerse={currentVerse || 1}
          onSelect={(bookId, chapter, verse) => {
            const { setNavSelectedVerse } = useBibleStore.getState();
            setLocation(bookId, chapter);
            setShowUnifiedPicker(false);
            // Scroll to verse and highlight if specified
            if (verse) {
              // Set highlight
              setNavSelectedVerse(verse);
              // Clear highlight after 3 seconds
              setTimeout(() => {
                setNavSelectedVerse(null);
              }, 3000);
              // Scroll to verse
              setTimeout(() => {
                const verseElement = document.querySelector(`[data-verse="${verse}"]`);
                if (verseElement) {
                  verseElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
              }, 100);
            }
          }}
          onClose={() => setShowUnifiedPicker(false)}
        />
      )}

      {/* Overflow menu — secondary actions, anchored under the ⋯ button */}
      {showOverflowMenu && (
        <ToolbarPopover
          triggerRef={overflowButtonRef}
          alignment="right"
          width={232}
          label="More actions"
          onClose={() => setShowOverflowMenu(false)}
          panelClassName="py-1"
        >
          <div role="menu" aria-label="More actions">
            {syncAvailable && (
              <button
                role="menuitem"
                onClick={() => { setShowOverflowMenu(false); setShowSyncPanel(true); }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left
                           text-scripture-text hover:bg-scripture-elevated transition-colors min-h-[44px]"
                title={getSyncStatusMessage(syncStatus)}
              >
                <span className={`text-lg flex-shrink-0 ${getStatusColorClass(syncStatus.state)} ${syncStatus.state === 'syncing' ? 'animate-spin' : ''}`}>
                  {getSyncStatusIcon(syncStatus)}
                </span>
                <span className="flex-1 min-w-0">Sync</span>
                <span className="text-xs text-scripture-muted truncate max-w-[45%]">{getSyncStatusMessage(syncStatus)}</span>
              </button>
            )}
            <button
              role="menuitem"
              onClick={openExport}
              disabled={!exportTranslation || !exportChapter}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left
                         text-scripture-text hover:bg-scripture-elevated transition-colors min-h-[44px]
                         disabled:opacity-40 disabled:cursor-not-allowed"
              title="Export this page (print, save as PDF, or copy)"
            >
              <svg className="w-5 h-5 flex-shrink-0 text-scripture-muted" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 4v12m0-12l-4 4m4-4l4 4" />
              </svg>
              Export page…
            </button>
            <button
              role="menuitem"
              onClick={() => { setShowOverflowMenu(false); usePanelStore.getState().openPanel('plans'); }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left
                         text-scripture-text hover:bg-scripture-elevated transition-colors min-h-[44px]"
            >
              <svg className="w-5 h-5 flex-shrink-0 text-scripture-muted" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
              Reading plans
            </button>
            {hasPlans && (
              <button
                role="menuitemcheckbox"
                aria-checked={promptEnabled}
                onClick={() => { setShowOverflowMenu(false); useReadingPlanStore.getState().setPromptEnabled(!promptEnabled); }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left
                           text-scripture-text hover:bg-scripture-elevated transition-colors min-h-[44px]"
                title="Show your plan's next reading at the top of the page"
              >
                <svg className="w-5 h-5 flex-shrink-0 text-scripture-muted" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 10-12 0v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                <span className="flex-1 min-w-0">Reading prompt</span>
                <SwitchTrack checked={promptEnabled} />
              </button>
            )}
            {!wide && (
              <button
                role="menuitem"
                onClick={() => { setShowOverflowMenu(false); setShowTextOptions(true); }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left
                           text-scripture-text hover:bg-scripture-elevated transition-colors min-h-[44px]"
              >
                <span className="w-5 flex-shrink-0 text-center text-base font-semibold text-scripture-muted" aria-hidden="true">Aa</span>
                Text options
              </button>
            )}
            <button
              role="menuitem"
              onClick={() => { setShowOverflowMenu(false); usePanelStore.getState().openPanel('settings'); }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left
                         text-scripture-text hover:bg-scripture-elevated transition-colors min-h-[44px]"
            >
              <svg className="w-5 h-5 flex-shrink-0 text-scripture-muted" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              Settings
            </button>
          </div>
        </ToolbarPopover>
      )}

      {/* Text options — anchored under the "Aa" button, or the ⋯ button on narrow layouts */}
      {showTextOptions && (
        <ToolbarPopover
          triggerRef={wide ? textOptionsButtonRef : overflowButtonRef}
          alignment="right"
          width={320}
          label="Text options"
          onClose={() => setShowTextOptions(false)}
          panelClassName="p-4 max-h-[80vh] overflow-y-auto custom-scrollbar"
        >
          <TextOptionsPanel />
        </ToolbarPopover>
      )}

      {/* Sync details - opened from the overflow menu, anchored to the ⋯ button */}
      {showSyncPanel && syncStatus && (
        <SyncDetailsPanel
          status={syncStatus}
          onClose={() => setShowSyncPanel(false)}
          onSync={handleSync}
          isSyncing={isSyncing}
          triggerRef={overflowButtonRef}
        />
      )}

      {/* ExportPopover - chapter/range export to Print, PDF, or clipboard */}
      {showExportPopover && exportTranslation && exportChapter && (
        <ExportPopover
          triggerRef={overflowButtonRef}
          translation={exportTranslation}
          book={exportChapter.book}
          chapter={exportChapter.chapter}
          verses={exportChapter.verses}
          onClose={() => setShowExportPopover(false)}
        />
      )}
    </>
  );
}

