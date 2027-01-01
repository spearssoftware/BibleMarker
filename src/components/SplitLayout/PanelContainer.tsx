import { CaretDownIcon, CaretRightIcon, PushPinIcon, XIcon } from '@phosphor-icons/react';
import { panelFillsPage, usePanelStore, type PanelType } from '@/stores/panelStore';
import { useAnnotationStore } from '@/stores/annotationStore';
import { useBibleStore } from '@/stores/bibleStore';
import { closePanelFromUser, useIsStudyMode } from '@/lib/appMode';
import { KeyWordManager } from '@/components/KeyWords';
import { ObservationToolsPanel } from '@/components/Observation';
import { AnalyzeToolsPanel } from '@/components/Analyze';
import { ReferenceToolsPanel } from '@/components/Reference';
import { SettingsPanel } from '@/components/Settings';
import { DiscoveryPanel } from '@/components/Discovery';
import type { VerseRef } from '@/types';

const PANEL_TITLES: Record<PanelType, string> = {
  keywords: 'Key Words',
  observe: 'Observe',
  analyze: 'Analyze',
  reference: 'Look Up',
  settings: 'Settings',
  discovery: 'Discover',
};

const HEADER_BUTTON_CLASSES =
  'flex h-11 min-w-11 items-center justify-center rounded-full hover:bg-scripture-elevated transition-colors';

export function PanelContainer() {
  const {
    activePanel,
    isPinned,
    isCollapsed,
    orientation,
    keywordInitialWord,
    keywordInitialPresetId,
    openRequestId,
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
  } = usePanelStore();
  const fillsPage = usePanelStore(panelFillsPage);

  const { selection, clearSelection } = useAnnotationStore();
  const isStudyMode = useIsStudyMode();

  if (!activePanel) return null;

  const selectedText = selection?.text ?? panelSelectedText;
  const verseRef: VerseRef | undefined = selection
    ? { book: selection.book, chapter: selection.chapter, verse: selection.startVerse }
    : panelVerseRef;

  const isHorizontal = orientation === 'horizontal';
  const title = PANEL_TITLES[activePanel];
  const pinnable = activePanel !== 'discovery' && !fillsPage;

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

  return (
    <div
      className="flex flex-col flex-1 min-h-0 bg-scripture-surface"
      {...(activePanel === 'discovery' ? { 'data-discover-panel': true } : {})}
    >
      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between pl-3 pr-1.5 py-0.5 bg-scripture-surface border-b border-scripture-border/30">
        <span className="pl-1 font-ui text-[17px] font-semibold text-scripture-text">{title}</span>
        <div className="flex items-center">
          {/* Pinning keeps a panel open while its contents would close it. Nothing in Discover or full-page Settings does. */}
          {pinnable && (
            <button
              onClick={() => setPinned(!isPinned)}
              className={`${HEADER_BUTTON_CLASSES} gap-1.5 px-2.5 text-sm font-ui ${isPinned ? 'text-scripture-accent' : 'text-scripture-text'}`}
              aria-label={isPinned ? 'Unpin panel' : 'Pin panel'}
              title={isPinned ? 'Unpin panel' : 'Pin panel'}
            >
              <PushPinIcon size={18} weight={isPinned ? 'fill' : 'regular'} aria-hidden />
              <span>{isPinned ? 'Pinned' : 'Pin'}</span>
            </button>
          )}

          {/* Collapse (only when pinned) */}
          {isPinned && pinnable && (
            <button
              onClick={() => setCollapsed(!isCollapsed)}
              className={`${HEADER_BUTTON_CLASSES} text-scripture-text`}
              aria-label={isCollapsed ? 'Expand panel' : 'Collapse panel'}
              title={isCollapsed ? 'Expand panel' : 'Collapse panel'}
            >
              {isHorizontal ? <CaretRightIcon size={20} weight="bold" aria-hidden /> : <CaretDownIcon size={20} weight="bold" aria-hidden />}
            </button>
          )}

          {/* Close */}
          <button
            onClick={handleClose}
            className={`${HEADER_BUTTON_CLASSES} text-scripture-text`}
            aria-label="Close panel"
            title="Close panel"
          >
            <XIcon size={20} weight="bold" aria-hidden />
          </button>
        </div>
      </div>

      {/* Panel body — panels handle their own internal scrolling */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {activePanel === 'keywords' && (
          <KeyWordManager
            key={openRequestId}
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
            openRequestId={openRequestId}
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
      </div>
    </div>
  );
}
