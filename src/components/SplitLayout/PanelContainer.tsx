import { usePanelStore, type PanelType } from '@/stores/panelStore';
import { useAnnotationStore } from '@/stores/annotationStore';
import { useBibleStore } from '@/stores/bibleStore';
import { closePanelFromUser, useIsStudyMode } from '@/lib/appMode';
import { KeyWordManager } from '@/components/KeyWords';
import { ObservationToolsPanel } from '@/components/Observation';
import { AnalyzeToolsPanel } from '@/components/Analyze';
import { ReferenceToolsPanel } from '@/components/Reference';
import { SettingsPanel } from '@/components/Settings';
import { DiscoveryPanel } from '@/components/Discovery';
import { ReadingPlansPanel } from '@/components/ReadingPlans';
import type { VerseRef } from '@/types';

const PANEL_TITLES: Record<PanelType, string> = {
  keywords: 'Key Words',
  observe: 'Observe',
  analyze: 'Analyze',
  reference: 'Study Tools',
  settings: 'Settings',
  discovery: 'Discover',
  plans: 'Reading plans',
};

const HEADER_BUTTON_CLASSES =
  'flex h-11 min-w-11 items-center justify-center rounded-lg hover:bg-scripture-elevated transition-colors';

const HEADER_ICON_PROPS = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.25,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

export function PanelContainer() {
  const {
    activePanel,
    isPinned,
    isCollapsed,
    orientation,
    keywordInitialWord,
    keywordInitialPresetId,
    keywordRequestId,
    observeInitialTab,
    observeInitialListId,
    observeVerseRef,
    observeAutoCreate,
    analyzeInitialTab,
    analyzeThemeSearchTerm,
    referenceInitialTab,
    referenceEntitySlug,
    referenceEntityType,
    referenceSearchQuery,
    referenceStrongsNumber,
    referenceVerse,
    settingsInitialTab,
    panelSelectedText,
    panelVerseRef,
    setPinned,
    setCollapsed,
    plansInitialPlanId,
  } = usePanelStore();

  const { selection, clearSelection } = useAnnotationStore();
  const isStudyMode = useIsStudyMode();

  if (!activePanel) return null;

  const selectedText = selection?.text ?? panelSelectedText;
  const verseRef: VerseRef | undefined = selection
    ? { book: selection.book, chapter: selection.chapter, verse: selection.startVerse }
    : panelVerseRef;

  const isHorizontal = orientation === 'horizontal';
  const title = PANEL_TITLES[activePanel];

  const handleClose = () => {
    // When closing the Reference panel, jump back to original location
    if (activePanel === 'reference') {
      const { locationHistory } = useBibleStore.getState();
      if (locationHistory.length > 0) {
        // Jump to the bottom of the stack (original location)
        const origin = locationHistory[0];
        useBibleStore.setState({
          currentBook: origin.book,
          currentChapter: origin.chapter,
          chapter: null,
          navSelectedVerse: null,
          locationHistory: [],
        });
      }
    }
    clearSelection();
    closePanelFromUser();
  };

  const handleKeywordPresetCreated = async () => {
    clearSelection();
    if (isPinned) return;
    closePanelFromUser();
  };

  // On a phone the split covers the text, so "Read" closes the panel; a pinned or side-by-side panel stays.
  const handlePlanNavigate = () => {
    if (isPinned || isHorizontal) return;
    clearSelection();
    closePanelFromUser();
  };

  return (
    <div
      className="flex flex-col flex-1 min-h-0 bg-scripture-surface"
      {...(activePanel === 'discovery' ? { 'data-discover-panel': true } : {})}
    >
      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between pl-3 pr-1.5 py-0.5 bg-scripture-surface border-b border-scripture-border/30">
        <span className="text-sm font-medium text-scripture-text">{title}</span>
        <div className="flex items-center">
          {/* Pinning keeps a panel open while its contents would close it. Nothing in Discover does. */}
          {activePanel !== 'discovery' && (
            <button
              onClick={() => setPinned(!isPinned)}
              className={`${HEADER_BUTTON_CLASSES} gap-1.5 px-2.5 text-sm font-ui ${isPinned ? 'text-scripture-accent' : 'text-scripture-text'}`}
              aria-label={isPinned ? 'Unpin panel' : 'Pin panel'}
              title={isPinned ? 'Unpin panel' : 'Pin panel'}
            >
              <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M9.828.722a.5.5 0 0 1 .354.146l4.95 4.95a.5.5 0 0 1 0 .707c-.48.48-1.072.588-1.503.588-.177 0-.335-.018-.46-.039l-3.134 3.134a5.927 5.927 0 0 1 .16 1.013c.046.702-.032 1.687-.72 2.375a.5.5 0 0 1-.707 0l-2.829-2.828-3.182 3.182c-.195.195-1.219.902-1.414.707-.195-.195.512-1.22.707-1.414l3.182-3.182-2.828-2.829a.5.5 0 0 1 0-.707c.688-.688 1.673-.767 2.375-.72a5.922 5.922 0 0 1 1.013.16l3.134-3.133a2.772 2.772 0 0 1-.04-.461c0-.43.108-1.022.589-1.503a.5.5 0 0 1 .353-.146z"/>
              </svg>
              <span>{isPinned ? 'Pinned' : 'Pin'}</span>
            </button>
          )}

          {/* Collapse (only when pinned) */}
          {isPinned && activePanel !== 'discovery' && (
            <button
              onClick={() => setCollapsed(!isCollapsed)}
              className={`${HEADER_BUTTON_CLASSES} text-scripture-text`}
              aria-label={isCollapsed ? 'Expand panel' : 'Collapse panel'}
              title={isCollapsed ? 'Expand panel' : 'Collapse panel'}
            >
              <svg {...HEADER_ICON_PROPS}>
                <path d={isHorizontal ? 'm9 5 7 7-7 7' : 'm5 9 7 7 7-7'} />
              </svg>
            </button>
          )}

          {/* Close */}
          <button
            onClick={handleClose}
            className={`${HEADER_BUTTON_CLASSES} text-scripture-text`}
            aria-label="Close panel"
            title="Close panel"
          >
            <svg {...HEADER_ICON_PROPS}>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      </div>

      {/* Panel body — panels handle their own internal scrolling */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {activePanel === 'keywords' && (
          <KeyWordManager
            key={keywordRequestId}
            onClose={handleClose}
            simple={!isStudyMode}
            initialPresetId={keywordInitialPresetId}
            initialWord={keywordInitialWord}
            onPresetCreated={handleKeywordPresetCreated}
          />
        )}
        {activePanel === 'observe' && (
          <ObservationToolsPanel
            onClose={handleClose}
            initialTab={observeInitialTab}
            selectedText={selectedText}
            verseRef={verseRef ?? observeVerseRef}
            initialListId={observeInitialListId}
            autoCreate={observeAutoCreate}
          />
        )}
        {activePanel === 'analyze' && (
          <AnalyzeToolsPanel
            onClose={handleClose}
            initialTab={analyzeInitialTab}
            selectedText={selectedText}
            verseRef={verseRef}
            themeSearchTerm={analyzeThemeSearchTerm}
          />
        )}
        {activePanel === 'reference' && (
          <ReferenceToolsPanel
            onClose={handleClose}
            initialTab={referenceInitialTab}
            entitySlug={referenceEntitySlug}
            entityType={referenceEntityType}
            searchQuery={referenceSearchQuery}
            strongsNumber={referenceStrongsNumber}
            verse={referenceVerse}
          />
        )}
        {activePanel === 'settings' && (
          <SettingsPanel onClose={handleClose} initialTab={settingsInitialTab} />
        )}
        {activePanel === 'discovery' && <DiscoveryPanel />}
        {activePanel === 'plans' && (
          <ReadingPlansPanel
            // A request for a plan opens it even when the panel was left on another view.
            key={plansInitialPlanId ? `${plansInitialPlanId}:${keywordRequestId}` : 'list'}
            initialPlanId={plansInitialPlanId}
            onNavigate={handlePlanNavigate}
          />
        )}
      </div>
    </div>
  );
}
