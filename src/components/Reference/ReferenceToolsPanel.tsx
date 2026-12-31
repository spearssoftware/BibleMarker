import { useState } from 'react';
import { PanelTabs, type PanelTab } from '@/components/shared';
import { useIsStudyMode } from '@/lib/appMode';
import type { ReferenceEntityType, ReferenceTab } from '@/stores/panelStore';
import { ChapterEntitiesTab } from './ChapterEntitiesTab';
import { PersonDetail } from './PersonDetail';
import { PlaceDetail } from './PlaceDetail';
import { EventDetail } from './EventDetail';
import { TopicDetail } from './TopicDetail';
import { CrossRefsTab } from './CrossRefsTab';
import { OriginalLanguageTab } from './OriginalLanguageTab';
import { StrongsTab } from './StrongsTab';
import { SearchTab } from './SearchTab';

interface ReferenceToolsPanelProps {
  onClose: () => void;
  initialTab?: ReferenceTab;
  entitySlug?: string;
  entityType?: ReferenceEntityType;
  searchQuery?: string;
  strongsNumber?: string;
  verse?: number;
}

/**
 * Tabs available in discovery-first (default) mode. Chapter and Search are
 * the everyday "who/where/where-else" lookups a reader reaches for without
 * any inductive-study intent. Strong's, Hebrew/Greek and Cross-Refs are the
 * language-study tools that come with the inductive toolkit (Cross-Refs is
 * also the raw form of the Discover panel's cross-reference card, so it stays
 * behind the toggle for now) — they're just not advertised by default; see
 * the deep-link handling below for when the reader explicitly asks for one.
 */
const DEFAULT_MODE_TABS: ReferenceTab[] = ['chapter', 'search'];

const TABS: PanelTab<ReferenceTab>[] = [
  { id: 'chapter', label: 'Chapter' },
  { id: 'search', label: 'Search' },
  { id: 'strongs', label: "Strong's" },
  { id: 'original-lang', label: 'Hebrew/Greek' },
  { id: 'cross-refs', label: 'Cross-Refs' },
];

interface DetailView {
  type: string;
  slug: string;
}

export function ReferenceToolsPanel({ onClose: _onClose, initialTab = 'chapter', entitySlug, entityType, searchQuery, strongsNumber, verse }: ReferenceToolsPanelProps) {
  const isStudyMode = useIsStudyMode();

  const [activeTab, setActiveTab] = useState<ReferenceTab>(initialTab);
  const [prevInitialTab, setPrevInitialTab] = useState(initialTab);
  // A deep link (e.g. the verse-number menu's Cross-Refs/Hebrew-Greek items)
  // explicitly asks for a specific tool. The default-mode filtering above is
  // about not *advertising* the deeper tools, not forbidding them when the
  // reader asks for one directly — so an explicit initialTab un-hides its own
  // tab, and it stays un-hidden for the life of this panel session (even if
  // the toggle later flips off) so the reader can navigate back to it.
  const [extraVisibleTabs, setExtraVisibleTabs] = useState<ReferenceTab[]>(
    DEFAULT_MODE_TABS.includes(initialTab) ? [] : [initialTab]
  );
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setActiveTab(initialTab);
    if (!DEFAULT_MODE_TABS.includes(initialTab) && !extraVisibleTabs.includes(initialTab)) {
      setExtraVisibleTabs([...extraVisibleTabs, initialTab]);
    }
  }

  const visibleTabIds = isStudyMode
    ? TABS.map(t => t.id)
    : [...DEFAULT_MODE_TABS, ...extraVisibleTabs];
  const visibleTabs = TABS.filter(t => visibleTabIds.includes(t.id));

  // A tab can still end up hidden — e.g. the toggle flips off while the panel
  // is open and the reader had manually navigated to a tool tab that was
  // never deep-linked — fall back to the first visible one. tsconfig has no
  // noUncheckedIndexedAccess, so guard the empty-array case explicitly.
  const effectiveTab = visibleTabs.some(t => t.id === activeTab) ? activeTab : (visibleTabs[0]?.id ?? 'chapter');

  // Seed the detail view from entitySlug + entityType so mounting with a deep
  // link works on mount; the prev* trackers below handle subsequent changes.
  // A slug without a type has no detail view to open, so it is ignored.
  const [detailView, setDetailView] = useState<DetailView | null>(
    entitySlug && entityType ? { type: entityType, slug: entitySlug } : null
  );
  const [prevEntitySlug, setPrevEntitySlug] = useState(entitySlug);
  const [prevEntityType, setPrevEntityType] = useState(entityType);
  if (entitySlug !== prevEntitySlug || entityType !== prevEntityType) {
    setPrevEntitySlug(entitySlug);
    setPrevEntityType(entityType);
    if (entitySlug && entityType) {
      setDetailView({ type: entityType, slug: entitySlug });
    }
  }

  const navigateToDetail = (type: string, slug: string) => {
    setDetailView({ type, slug });
  };

  const navigateBack = () => {
    setDetailView(null);
  };

  const renderDetail = () => {
    if (!detailView) return null;

    switch (detailView.type) {
      case 'person':
        return <PersonDetail slug={detailView.slug} onNavigate={navigateToDetail} onBack={navigateBack} />;
      case 'place':
        return <PlaceDetail slug={detailView.slug} onNavigate={navigateToDetail} onBack={navigateBack} />;
      case 'event':
        return <EventDetail slug={detailView.slug} onNavigate={navigateToDetail} onBack={navigateBack} />;
      case 'topic':
        return <TopicDetail slug={detailView.slug} onNavigate={navigateToDetail} onBack={navigateBack} />;
      default:
        return (
          <div className="p-4">
            <button
              onClick={navigateBack}
              className="flex items-center gap-1 text-sm text-scripture-muted hover:text-scripture-text transition-colors mb-2"
            >
              ← Back
            </button>
            <p className="text-sm text-scripture-muted">No detail view for type: {detailView.type}</p>
          </div>
        );
    }
  };

  const renderTabContent = () => {
    switch (effectiveTab) {
      case 'chapter':
        return <ChapterEntitiesTab navigateToDetail={navigateToDetail} />;
      case 'search':
        return <SearchTab key={searchQuery} navigateToDetail={navigateToDetail} initialQuery={searchQuery} />;
      case 'cross-refs':
        return <CrossRefsTab key={verse} initialVerse={verse} />;
      case 'original-lang':
        return <OriginalLanguageTab key={verse} initialVerse={verse} />;
      case 'strongs':
        return <StrongsTab key={strongsNumber} initialNumber={strongsNumber} />;
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative" role="dialog" aria-label="Look Up" aria-modal="true">
      <div className="flex-shrink-0 border-b border-scripture-border/40">
        <PanelTabs
          tabs={visibleTabs}
          active={detailView ? null : effectiveTab}
          onChange={(tab) => {
            setActiveTab(tab);
            setDetailView(null);
          }}
          idPrefix="reference"
          ariaLabel="Look up sections"
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 custom-scrollbar">
        {detailView ? (
          renderDetail()
        ) : (
          <div
            role="tabpanel"
            id={`reference-tabpanel-${effectiveTab}`}
            aria-labelledby={`reference-tab-${effectiveTab}`}
          >
            {renderTabContent()}
          </div>
        )}
      </div>
    </div>
  );
}
