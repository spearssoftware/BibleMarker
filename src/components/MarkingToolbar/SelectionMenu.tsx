/**
 * Selection Menu Component
 * 
 * Context menu that appears when text is selected, replacing the bottom toolbar.
 * Provides all marking and observation options in a compact menu.
 */

import { useState, useEffect, useRef, useMemo } from 'react';
import { useAnnotationStore, type TextSelection } from '@/stores/annotationStore';
import type { MarkingPreset, HighlightColor } from '@/types';
import { getHighlightColorHex, HIGHLIGHT_COLORS, QUICK_HIGHLIGHT_DEFAULTS } from '@/types';
import { markInk } from '@/lib/markInk';
import { SymbolIcon } from '@/lib/symbolDisplay';
import { isCommonPronoun } from '@/types';
import { scopeLabel } from '@/types';
import { Button, SegmentedControl } from '@/components/shared';
import { useDiscoveryPrefsStore, type MarkingStyleChoice } from '@/stores/discoveryPrefsStore';
import { findPresetMarkingWord, isChapterOnlyPreset, type ChapterWordMatch } from '@/lib/keywordMatching';

export type ApplyScope = 'here' | 'all';

/** Total swatches shown in the quick-highlight row (recent colors + fill). */
const QUICK_HIGHLIGHT_COUNT = 8;

const STYLE_OPTIONS: { value: MarkingStyleChoice; label: string }[] = [
  { value: 'highlight', label: 'Highlight' },
  { value: 'underline', label: 'Underline' },
  { value: 'textColor', label: 'Text color' },
];

const STYLE_LABELS: Record<MarkingStyleChoice, string> = {
  highlight: 'Highlight',
  underline: 'Underline',
  textColor: 'Text color',
};

type MarkScope = 'here' | 'chapter';

interface SelectionMenuProps {
  selection: TextSelection;
  presets: MarkingPreset[];
  /** Whether cross-translation propagation is available (i.e. at least
   * one other installed translation exists). When false, the scope
   * toggle is hidden since there's nothing to propagate to. */
  canPropagate?: boolean;
  /** When false (tools off), the sheet is a plain marking sheet — style
   * row, swatches, "just here" / "every one in this chapter", Cancel — and
   * the inductive toolkit items (Key Word, Observe, etc.) are hidden. */
  advanced?: boolean;
  onApplyPreset: (preset: MarkingPreset, scope: ApplyScope) => void;
  onAddAsVariant: (preset: MarkingPreset) => void;
  onOpenKeyWordManager: () => void;
  onQuickAddKeyword: (type: 'person' | 'place') => void;
  onAddToList: () => void;
  onReferenceLookup: () => void;
  onQuickHighlight: (color: HighlightColor, style: MarkingStyleChoice) => void;
  /** The selected single word and its chapter count, when "every one in
   * this chapter" is on offer (tools off only). Null for multi-word
   * selections, pronouns, and words that appear only once. */
  chapterWord?: ChapterWordMatch | null;
  onMarkChapter?: (match: ChapterWordMatch, style: MarkingStyleChoice, color: HighlightColor) => void;
  onRemoveChapterMark?: (preset: MarkingPreset) => void;
  /** Open the Key Words panel on the preset that already marks the word. */
  onEditChapterMark?: (preset: MarkingPreset) => void;
  onCancel: () => void;
  onClose: () => void;
}

export function SelectionMenu({
  selection,
  presets,
  canPropagate = false,
  advanced = true,
  onApplyPreset,
  onAddAsVariant,
  onOpenKeyWordManager,
  onQuickAddKeyword,
  onAddToList,
  onReferenceLookup,
  onQuickHighlight,
  chapterWord = null,
  onMarkChapter,
  onRemoveChapterMark,
  onEditChapterMark,
  onCancel,
  onClose,
}: SelectionMenuProps) {
  const storedStyle = useDiscoveryPrefsStore(s => s.markingStyle);
  const setMarkingStyle = useDiscoveryPrefsStore(s => s.setMarkingStyle);
  // The style row is a tools-off control; the inductive sheet keeps its
  // highlight-only swatches.
  const markingStyle: MarkingStyleChoice = advanced ? 'highlight' : storedStyle;
  const [markScope, setMarkScope] = useState<MarkScope>('here');
  const [showApplyKeyWordSubmenu, setShowApplyKeyWordSubmenu] = useState(false);
  const [showAddVariantSubmenu, setShowAddVariantSubmenu] = useState(false);
  const [keywordSearch, setKeywordSearch] = useState('');
  // Apply propagates to every other installed translation by default.
  // User can opt out for a single action via this toggle.
  const [thisTranslationOnly, setThisTranslationOnly] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const applyKeyWordRef = useRef<HTMLButtonElement>(null);
  const addVariantRef = useRef<HTMLButtonElement>(null);

  // Close menu on Escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setKeywordSearch('');
        onClose();
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  // Close submenus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowApplyKeyWordSubmenu(false);
        setShowAddVariantSubmenu(false);
        setKeywordSearch('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);


  // Quick-highlight row: the reader's own recently-used colors first (most
  // recent first), filled out to 8 total from a hue-spread default set (not
  // the hue-sorted palette, which clusters reds/pinks together) so the row
  // stays a compact, visually distinct strip instead of all 39 swatches.
  const recentColors = useAnnotationStore(s => s.preferences.recentColors);
  const quickColors = useMemo(() => {
    const colors: HighlightColor[] = [...recentColors];
    for (const color of QUICK_HIGHLIGHT_DEFAULTS) {
      if (colors.length >= QUICK_HIGHLIGHT_COUNT) break;
      if (!colors.includes(color)) colors.push(color);
    }
    return colors.slice(0, QUICK_HIGHLIGHT_COUNT);
  }, [recentColors]);

  const keywordPresets = presets.filter((p) => p.word);
  const sortedPresets = useMemo(
    () =>
      [...keywordPresets].sort(
        (a, b) => (b.usageCount || 0) - (a.usageCount || 0) || (a.word || '').localeCompare(b.word || '')
      ),
    [keywordPresets]
  );
  const filteredPresets = useMemo(() => {
    if (!keywordSearch.trim()) return sortedPresets;
    const q = keywordSearch.trim().toLowerCase();
    return sortedPresets.filter(
      (p) =>
        p.word?.toLowerCase().includes(q) ||
        (p.variants || []).some((v) => (typeof v === 'string' ? v : v.text).toLowerCase().includes(q))
    );
  }, [sortedPresets, keywordSearch]);

  const presetsByScope = useMemo(() => {
    const global: MarkingPreset[] = [];
    const book: MarkingPreset[] = [];
    const chapter: MarkingPreset[] = [];
    for (const p of filteredPresets) {
      if (p.scopes?.some(s => s.chapter !== undefined)) chapter.push(p);
      else if (p.scopes && p.scopes.length > 0) book.push(p);
      else global.push(p);
    }
    return { global, book, chapter };
  }, [filteredPresets]);



  const existingChapterPreset = !advanced && chapterWord
    ? findPresetMarkingWord(presets, chapterWord.word, selection.book, selection.chapter)
    : undefined;
  const chapterPresetRemovable =
    !!existingChapterPreset && isChapterOnlyPreset(existingChapterPreset, selection.book, selection.chapter);
  const markEveryInChapter = !advanced && markScope === 'chapter' && !existingChapterPreset;

  const renderPresetButton = (p: MarkingPreset, action: 'apply' | 'variant') => (
    <button
      key={p.id}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (action === 'apply') {
          const scope: ApplyScope = canPropagate && !thisTranslationOnly ? 'all' : 'here';
          onApplyPreset(p, scope);
        } else {
          onAddAsVariant(p);
        }
        onClose();
      }}
      className="w-full px-3 py-2 text-left text-sm font-ui text-scripture-text
               hover:bg-scripture-surface hover:border-l-2 hover:border-l-scripture-accent flex items-center gap-2"
    >
      {p.symbol && (
        <span
          className="text-base flex-shrink-0"
          style={{
            color: p.highlight?.color ? markInk(p.highlight.color) : undefined,
          }}
        >
          <SymbolIcon symbol={p.symbol} size="1em" />
        </span>
      )}
      {p.highlight && (
        <span
          className="w-4 h-4 rounded border border-scripture-border/30 flex-shrink-0"
          style={{ backgroundColor: getHighlightColorHex(p.highlight.color) + '60' }}
        />
      )}
      <span className="truncate flex-1">
        {p.word}
        {p.scopes && p.scopes.length > 0 && (
          <span className="text-scripture-muted text-xs ml-1">
            ({scopeLabel(p.scopes)})
          </span>
        )}
      </span>
    </button>
  );

  const renderScopeSection = (title: string, items: MarkingPreset[], action: 'apply' | 'variant') => {
    if (items.length === 0) return null;
    return (
      <div key={title} className="mb-2">
        <div className="px-3 py-1 text-xs font-ui font-semibold text-scripture-muted uppercase tracking-wider">
          {title}
        </div>
        {items.map((p) => renderPresetButton(p, action))}
      </div>
    );
  };

  const renderKeywordList = (action: 'apply' | 'variant', inline = false) => (
    <div
      className={`flex flex-col bg-scripture-elevated border border-scripture-border/30 rounded-lg
                  ${inline ? 'w-full max-h-64' : 'w-[280px]'}`}
      onClick={(e) => e.stopPropagation()}
    >
      {action === 'apply' && canPropagate && (
        <label className="mx-2 mt-2 flex items-center gap-2 px-2 py-1.5 text-xs font-ui text-scripture-muted cursor-pointer select-none">
          <input
            type="checkbox"
            checked={thisTranslationOnly}
            onChange={(e) => setThisTranslationOnly(e.target.checked)}
            className="accent-scripture-accent"
          />
          <span>This translation only</span>
        </label>
      )}
      <input
        type="search"
        placeholder="Search keywords..."
        value={keywordSearch}
        onChange={(e) => setKeywordSearch(e.target.value)}
        className="mx-2 mt-2 mb-1 px-2 py-1.5 text-sm bg-scripture-surface border border-scripture-border/50 rounded
                   text-scripture-text placeholder:text-scripture-muted focus:outline-none focus:ring-2 focus:ring-scripture-accent"
      />
      <div className="max-h-[60vh] overflow-y-auto py-1.5 custom-scrollbar">
        {renderScopeSection('All Books', presetsByScope.global, action)}
        {renderScopeSection('Book', presetsByScope.book, action)}
        {renderScopeSection('Chapter', presetsByScope.chapter, action)}
      </div>
    </div>
  );

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 z-40 bg-scripture-scrim/20" 
        onClick={onClose}
        aria-hidden="true"
      />
      
      {/* Menu - unified bottom sheet on all devices */}
      <div
        ref={menuRef}
        className="fixed z-50 bottom-0 left-0 right-0 bg-scripture-surface shadow-2xl overflow-visible
                   rounded-t-2xl animate-slide-up-sheet pb-safe-bottom
                   sm:left-1/2 sm:-translate-x-1/2 sm:max-w-[400px]"
        role="menu"
        aria-label="Text selection options"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="flex justify-center py-2">
          <div className="w-10 h-1 bg-scripture-border/50 rounded-full" />
        </div>
        {/* Selected word chip */}
        {selection.text && (
          <div className="px-4 pb-2 flex justify-center">
            <span className="inline-block px-3 py-1 rounded-full bg-scripture-accent/15 text-scripture-accent text-sm font-ui font-semibold truncate max-w-full">
              &ldquo;{selection.text.trim()}&rdquo;
            </span>
          </div>
        )}
        <div className="flex flex-col min-w-0">
          {/* Main menu buttons */}
          <div className="p-2 space-y-1 overflow-y-auto custom-scrollbar flex-shrink-0 max-h-[70vh] px-4 pb-4">
          {!advanced && (
            <SegmentedControl
              options={STYLE_OPTIONS}
              value={markingStyle}
              onChange={setMarkingStyle}
              size="sm"
              columns={3}
              ariaLabel="Marking style"
              className="py-1"
            />
          )}

          {/* Color swatches — the marking surface in both modes. */}
          <div className="flex flex-wrap gap-2 py-1" role="group" aria-label={`${STYLE_LABELS[markingStyle]} color`}>
            {quickColors.map((color) => (
              <button
                key={color}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (markEveryInChapter && chapterWord) {
                    onMarkChapter?.(chapterWord, markingStyle, color);
                  } else {
                    onQuickHighlight(color, markingStyle);
                  }
                  onClose();
                }}
                className="w-9 h-9 rounded-full border border-scripture-border/30 shadow-sm
                         hover:scale-110 transition-transform duration-150 touch-target"
                style={{ backgroundColor: HIGHLIGHT_COLORS[color] }}
                aria-label={`${STYLE_LABELS[markingStyle]} ${color}`}
                title={color}
              />
            ))}
          </div>

          {!advanced && chapterWord && (
            existingChapterPreset ? (
              <div className="flex items-center justify-between gap-3 py-1">
                <p className="text-sm font-ui text-scripture-muted">
                  {chapterPresetRemovable
                    ? <>Every &ldquo;{chapterWord.word}&rdquo; in this chapter is marked.</>
                    : <>&ldquo;{chapterWord.word}&rdquo; is already marked by a key word in this chapter.</>}
                </p>
                <div className="flex gap-2 flex-shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onEditChapterMark?.(existingChapterPreset);
                    onClose();
                  }}
                  aria-label={`Edit the mark on \u201c${chapterWord.word}\u201d in Key Words`}
                >
                  Edit
                </Button>
                {chapterPresetRemovable && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onRemoveChapterMark?.(existingChapterPreset);
                      onClose();
                    }}
                    aria-label={`Remove the mark from every \u201c${chapterWord.word}\u201d in this chapter`}
                  >
                    Remove
                  </Button>
                )}
                </div>
              </div>
            ) : (
              <SegmentedControl
                options={[
                  { value: 'here', label: 'Just here' },
                  {
                    value: 'chapter',
                    label: `Every \u201c${chapterWord.word}\u201d in this chapter (${chapterWord.count})`,
                  },
                ]}
                value={markScope}
                onChange={setMarkScope}
                size="sm"
                columns={2}
                ariaLabel="Where to mark"
                className="py-1"
              />
            )
          )}

          {advanced && (
            <>
            <div className="border-t border-scripture-border/30 my-1" />

            {/* Key Word */}
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenKeyWordManager();
                onClose();
              }}
              className="w-full px-4 py-2.5 text-left rounded-lg bg-scripture-elevated hover:bg-scripture-border
                       transition-all duration-200 flex items-center gap-3 text-sm font-ui font-medium
                       hover:shadow-sm text-scripture-text"
              role="menuitem"
              aria-label="Create key word"
            >
              <span className="text-lg" aria-hidden="true">➕</span>
              <span>Key Word</span>
            </button>

            {/* Add as a Match */}
            {!isCommonPronoun(selection.text) && keywordPresets.length > 0 && (
              <div className="relative">
                <button
                  ref={addVariantRef}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowApplyKeyWordSubmenu(false);
                    setShowAddVariantSubmenu(!showAddVariantSubmenu);
                  }}
                  className={`w-full pl-4 pr-3 py-2.5 text-left rounded-lg transition-all duration-200 flex items-center justify-between text-sm font-ui font-medium
                           hover:shadow-sm text-scripture-text
                           ${showAddVariantSubmenu
                             ? 'bg-scripture-accent/20 dark:bg-scripture-accent/30 border border-scripture-accent'
                             : 'bg-scripture-elevated hover:bg-scripture-border'
                           }`}
                  role="menuitem"
                  aria-label="Add as a match"
                  aria-expanded={showAddVariantSubmenu}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-lg" aria-hidden="true">➕</span>
                    <span>Add as a Match</span>
                  </div>
                  <span className="text-xs opacity-70 ml-2">▶</span>
                </button>
                {showAddVariantSubmenu && (
                  <div className="mt-1">{renderKeywordList('variant', true)}</div>
                )}
              </div>
            )}

            {/* Apply Key Word */}
            {keywordPresets.length > 0 && (
              <div className="relative">
                <button
                  ref={applyKeyWordRef}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowAddVariantSubmenu(false);
                    setShowApplyKeyWordSubmenu(!showApplyKeyWordSubmenu);
                  }}
                  className={`w-full pl-4 pr-3 py-2.5 text-left rounded-lg transition-all duration-200 flex items-center justify-between text-sm font-ui font-medium
                           hover:shadow-sm text-scripture-text
                           ${showApplyKeyWordSubmenu
                             ? 'bg-scripture-accent/20 dark:bg-scripture-accent/30 border border-scripture-accent'
                             : 'bg-scripture-elevated hover:bg-scripture-border'
                           }`}
                  role="menuitem"
                  aria-label="Apply key word"
                  aria-expanded={showApplyKeyWordSubmenu}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-lg" aria-hidden="true">🔑</span>
                    <span>Apply Key Word</span>
                  </div>
                  <span className="text-xs opacity-70 ml-2">▶</span>
                </button>
                {showApplyKeyWordSubmenu && (
                  <div className="mt-1">{renderKeywordList('apply', true)}</div>
                )}
              </div>
            )}

            {/* Add Person */}
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onQuickAddKeyword('person');
                onClose();
              }}
              className="w-full px-4 py-2.5 text-left rounded-lg bg-scripture-elevated hover:bg-scripture-border
                       transition-all duration-200 flex items-center gap-3 text-sm font-ui font-medium
                       hover:shadow-sm text-scripture-text"
              role="menuitem"
              aria-label="Add person"
            >
              <span className="text-lg" aria-hidden="true">👤</span>
              <span>Add Person</span>
            </button>

            {/* Add Place */}
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onQuickAddKeyword('place');
                onClose();
              }}
              className="w-full px-4 py-2.5 text-left rounded-lg bg-scripture-elevated hover:bg-scripture-border
                       transition-all duration-200 flex items-center gap-3 text-sm font-ui font-medium
                       hover:shadow-sm text-scripture-text"
              role="menuitem"
              aria-label="Add place"
            >
              <span className="text-lg" aria-hidden="true">📍</span>
              <span>Add Place</span>
            </button>

            {/* Observe */}
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onAddToList();
                onClose();
              }}
              className="w-full px-4 py-2.5 text-left rounded-lg bg-scripture-elevated hover:bg-scripture-border
                       transition-all duration-200 flex items-center gap-3 text-sm font-ui font-medium
                       hover:shadow-sm text-scripture-text"
              role="menuitem"
              aria-label="Add observation"
            >
              <span className="text-lg" aria-hidden="true">🔍</span>
              <span>Observe</span>
            </button>

            {/* Reference Lookup */}
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onReferenceLookup();
                onClose();
              }}
              className="w-full px-4 py-2.5 text-left rounded-lg bg-scripture-elevated hover:bg-scripture-border
                       transition-all duration-200 flex items-center gap-3 text-sm font-ui font-medium
                       hover:shadow-sm text-scripture-text"
              role="menuitem"
              aria-label="Look up in study tools"
            >
              <span className="text-lg" aria-hidden="true">📖</span>
              <span>Study Tools</span>
            </button>
            </>
          )}

          {/* Divider */}
          <div className="border-t border-scripture-border/30 my-1" />

          {/* Cancel */}
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onCancel();
              onClose();
            }}
            className="w-full px-4 py-2.5 text-left rounded-lg bg-scripture-elevated hover:bg-scripture-border
                     transition-all duration-200 flex items-center gap-3 text-sm font-ui font-medium
                     hover:shadow-sm text-scripture-text"
            role="menuitem"
            aria-label="Cancel selection"
          >
            <span>Cancel</span>
          </button>
        </div>

        </div>
      </div>
    </>
  );
}
