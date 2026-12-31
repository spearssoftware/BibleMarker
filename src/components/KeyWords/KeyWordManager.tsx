/**
 * Key Word Manager Component
 * 
 * UI for creating, editing, and managing key word definitions.
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useMarkingPresetStore } from '@/stores/markingPresetStore';
import { useBibleStore } from '@/stores/bibleStore';
import { useStudyStore } from '@/stores/studyStore';
import { useEffectiveStudyId } from '@/lib/effectiveStudy';
import { createMarkingPreset, KEY_WORD_CATEGORIES, getCategoryForSymbol, scopeLabel, MARKING_STYLE_OPTIONS, type KeyWordCategory, type MarkingPreset, type MarkingStyle, type PresetScope, type Variant } from '@/types';
import { filterPresetsForMode } from '@/lib/studyFilter';
import { SYMBOLS, SYMBOL_LABELS, SYMBOL_CATEGORIES, isLetterOrNumberSymbol, getHighlightColorHex, HIGHLIGHT_COLORS, HIGHLIGHT_COLORS_SORTED, getRandomHighlightColor, type SymbolKey, type HighlightColor } from '@/types';
import { markInk } from '@/lib/markInk';
import { SymbolIcon } from '@/lib/symbolDisplay';
import { MagnifyingGlassIcon, PlusIcon, XIcon } from '@phosphor-icons/react';
import { useAnnotationStore } from '@/stores/annotationStore';
import { Input, Textarea, Label, DropdownSelect, Checkbox, Button, SegmentedControl, IconButton, EditDeleteMenu, DisclosureCaret } from '@/components/shared';
import { getBookById, BIBLE_BOOKS } from '@/types';
import { useKeywordExclusionStore } from '@/stores/keywordExclusionStore';
import { toast } from '@/stores/toastStore';
import { createBookScopedKeywordPreset } from '@/lib/discoveryActions';
import { wordFormVariants } from '@/lib/keywordMatching';

type SimpleMarkingStyle = 'highlight' | 'underline' | 'textColor';

const SIMPLE_STYLE_OPTIONS: readonly { value: SimpleMarkingStyle; label: string }[] = [
  { value: 'highlight', label: 'Highlight' },
  { value: 'underline', label: 'Underline' },
  { value: 'textColor', label: 'Text color' },
];

/** Plural/possessive variants for a single word; none for a phrase. */
function autoVariants(word: string): Variant[] {
  return isMultiWordText(word) ? [] : wordFormVariants(word).map(text => ({ text }));
}

/** True when the variants are exactly the automatic forms of `word` (so a rename may regenerate them). */
function hasOnlyAutoVariants(variants: MarkingPreset['variants'], word: string | undefined): boolean {
  const texts = (variants ?? []).map(v => (typeof v === 'string' ? v : v.text));
  const auto = word ? autoVariants(word).map(v => v.text) : [];
  return texts.length === auto.length && texts.every((t, i) => t === auto[i]);
}

/** A word/phrase counts as multi-word when it has 2+ whitespace-separated tokens. */
function isMultiWordText(text: string): boolean {
  return text.trim().split(/\s+/).filter(Boolean).length > 1;
}

type CategoryFilter = KeyWordCategory | 'all';
type ScopeFilter = 'all' | 'global' | 'book' | 'chapter';

const CATEGORY_FILTERS: readonly { value: CategoryFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  ...(Object.keys(KEY_WORD_CATEGORIES) as KeyWordCategory[]).map(value => ({ value, label: KEY_WORD_CATEGORIES[value].label })),
];

const SCOPE_FILTERS: readonly { value: ScopeFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'global', label: 'All books' },
  { value: 'book', label: 'One book' },
  { value: 'chapter', label: 'One chapter' },
];

function FilterRow<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <div className="mb-1.5 text-[13px] text-scripture-muted">{label}</div>
      <div className="flex flex-wrap gap-2">
        {options.map(option => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={`min-h-[36px] rounded-full px-3.5 text-sm transition-colors
                        ${value === option.value
                          ? 'bg-scripture-accent text-scripture-onAccent'
                          : 'bg-scripture-elevated text-scripture-text hover:bg-scripture-border/50'}`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface KeyWordManagerProps {
  onClose?: () => void;
  /** When set, open in create mode with this word pre-filled (e.g. from "➕ Key Word" on selection) */
  initialWord?: string;
  initialSymbol?: SymbolKey;
  initialColor?: HighlightColor;
  /** When creating from a selection (initialWord), call after save to apply the new preset to that selection */
  onPresetCreated?: (preset: MarkingPreset) => void | Promise<void>;
  /** Inductive tools off: list, search, and a word / style / color editor only. New marks are custom,
   * scoped to the current chapter, in the active study. */
  simple?: boolean;
  /** Open straight to editing this preset (e.g. from tapping a marked word). */
  initialPresetId?: string;
}

export function KeyWordManager({ onClose: _onClose, initialWord, initialSymbol, initialColor, onPresetCreated, simple = false, initialPresetId }: KeyWordManagerProps) {
  const {
    presets,
    filterCategory,
    searchQuery,
    isLoading,
    loadPresets,
    addPreset,
    updatePreset,
    removePreset,
    selectPreset,
    setFilterCategory,
    setSearchQuery,
    getFilteredPresets,
  } = useMarkingPresetStore();
  
  const { currentBook, currentChapter } = useBibleStore();
  const activeStudyId = useEffectiveStudyId();

  // Seed create mode from initialWord so opening with a selection works on mount;
  // the prevInitialWord tracker below handles subsequent changes.
  const [isCreating, setIsCreating] = useState(!!initialWord && !initialPresetId);
  const [editingId, setEditingId] = useState<string | null>(initialPresetId ?? null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [filterScope, setFilterScope] = useState<ScopeFilter>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    loadPresets();
  }, [loadPresets]);

  // When opened with a selection (e.g. "➕ Key Word"), start in create mode
  const [prevInitialWord, setPrevInitialWord] = useState(initialWord);
  if (initialWord !== prevInitialWord) {
    setPrevInitialWord(initialWord);
    if (initialWord) {
      setIsCreating(true);
      setEditingId(null);
    }
  }

  // Filter presets by mode, active study (null = global only; study = global + study) and scope, then sort
  const filteredPresets = useMemo(() => {
    // Simple mode has no Filters bar, so a category filter left over from the
    // full toolkit must not silently hide marks: apply only the search box.
    const query = searchQuery.trim().toLowerCase();
    const searched = simple
      ? presets.filter(p =>
          !query ||
          p.word?.toLowerCase().includes(query) ||
          (p.variants || []).some(v => (typeof v === 'string' ? v : v.text).toLowerCase().includes(query))
        )
      : getFilteredPresets();
    let filtered = filterPresetsForMode(searched, activeStudyId, !simple);
    
    // Filter by scope
    if (!simple && filterScope !== 'all') {
      filtered = filtered.filter(preset => {
        if (filterScope === 'global') {
          return !preset.scopes || preset.scopes.length === 0;
        } else if (filterScope === 'book') {
          return preset.scopes && preset.scopes.length > 0 && preset.scopes.every(s => s.chapter === undefined);
        } else if (filterScope === 'chapter') {
          return preset.scopes?.some(s => s.chapter !== undefined) ?? false;
        }
        return true;
      });
    }
    
    // Sort by scope first (global, then book, then chapter), then alphabetical
    return filtered.sort((a, b) => {
      // Determine scope order: global = 0, book = 1, chapter = 2
      const getScopeOrder = (preset: MarkingPreset) => {
        if (!preset.scopes || preset.scopes.length === 0) return 0; // global first
        if (preset.scopes.some(s => s.chapter !== undefined)) return 2; // chapter-scoped last
        return 1; // book-scoped middle
      };
      
      const scopeA = getScopeOrder(a);
      const scopeB = getScopeOrder(b);
      
      if (scopeA !== scopeB) {
        return scopeA - scopeB;
      }
      
      // Same scope, sort alphabetically by word
      return (a.word || '').localeCompare(b.word || '');
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- filterCategory, presets, searchQuery are for stability; getFilteredPresets already reflects them
  }, [getFilteredPresets, activeStudyId, filterScope, presets, filterCategory, searchQuery, simple]);

  function handleCreate() {
    setIsCreating(true);
    setEditingId(null);
    selectPreset(null);
  }

  function handleEdit(preset: typeof presets[0]) {
    setEditingId(preset.id);
    setIsCreating(false);
    selectPreset(preset);
  }

  function handleCancel() {
    setIsCreating(false);
    setEditingId(null);
    selectPreset(null);
  }

  async function handleSave(formData: {
    word: string;
    variants: Variant[];
    symbol?: SymbolKey;
    color?: HighlightColor;
    marking: MarkingStyle;
    category: KeyWordCategory;
    description: string;
    autoSuggest: boolean;
    scopes?: PresetScope[];
    studyId?: string;
    caseSensitive?: boolean;
  }) {
    try {
      // Must produce something visible: a symbol, or a decoration that has a color.
      if (!formData.symbol && formData.marking === 'none') {
        toast.error('Add a symbol, an underline, or a highlight.');
        return;
      }
      if (formData.marking !== 'none' && !formData.color) {
        toast.error('Pick a color for the underline or highlight.');
        return;
      }
      // Keep highlight present (carrying color) so the symbol stays tinted even when
      // marking is 'none'. 'none' = color only, no text decoration drawn.
      const highlight = formData.color ? { style: formData.marking, color: formData.color } : undefined;
      const scopes = formData.scopes;
      if (editingId) {
        const existing = presets.find((p) => p.id === editingId);
        if (existing) {
            await updatePreset({
            ...existing,
            word: formData.word.trim() || undefined,
            variants: formData.variants,
            symbol: formData.symbol,
            highlight,
            category: formData.category,
            description: formData.description,
            autoSuggest: formData.autoSuggest,
            scopes,
            studyId: formData.studyId,
            caseSensitive: formData.caseSensitive,
            updatedAt: new Date(),
          });
        }
      } else {
        const preset = createMarkingPreset({
          word: formData.word.trim() || undefined,
          variants: formData.variants,
          symbol: formData.symbol,
          highlight,
          category: formData.category,
          description: formData.description,
          autoSuggest: formData.autoSuggest,
          scopes,
          studyId: formData.studyId,
          caseSensitive: formData.caseSensitive,
        });
        await addPreset(preset);
        if (initialWord && onPresetCreated) {
          await onPresetCreated(preset);
          return;
        }
      }
      handleCancel();
    } catch (error) {
      console.error('Failed to save key word:', error);
      toast.error('Failed to save key word. Please try again.');
    }
  }

  async function handleSimpleSave({ word, style, color }: { word: string; style: SimpleMarkingStyle; color: HighlightColor }) {
    try {
      const existing = editingId ? presets.find((p) => p.id === editingId) : undefined;
      if (existing) {
        // Only word and marking change; symbol, scopes, category and the rest stay as they were.
        const variants = word !== existing.word && hasOnlyAutoVariants(existing.variants, existing.word)
          ? autoVariants(word)
          : existing.variants;
        await updatePreset({ ...existing, word, variants, highlight: { style, color }, updatedAt: new Date() });
      } else {
        if (!currentBook) return;
        const preset = await createBookScopedKeywordPreset({
          word,
          variants: autoVariants(word),
          book: currentBook,
          chapter: currentChapter,
          studyId: activeStudyId || undefined,
          category: 'custom',
          highlight: { style, color },
        });
        if (initialWord && onPresetCreated) {
          await onPresetCreated(preset);
          return;
        }
      }
      handleCancel();
    } catch (error) {
      console.error('Failed to save key word:', error);
      toast.error('Failed to save key word. Please try again.');
    }
  }

  function handleDeleteClick(id: string) {
    // Prevent multiple simultaneous deletions
    if (deletingId || confirmDeleteId) {
      return;
    }
    
    setConfirmDeleteId(id);
  }

  async function confirmDelete() {
    if (!confirmDeleteId) return;
    
    const idToDelete = confirmDeleteId;
    setConfirmDeleteId(null);
    setDeletingId(idToDelete);
    
    try {
      await removePreset(idToDelete);
    } catch (error) {
      console.error('Failed to delete key word:', error);
      toast.error('Failed to delete key word. Please try again.');
    } finally {
      setDeletingId(null);
    }
  }

  function cancelDelete() {
    setConfirmDeleteId(null);
  }

  return (
    <div 
      className="flex flex-col flex-1 min-h-0 relative"
      role="dialog"
      aria-label="Key Word Manager"
      aria-modal="true"
    >
      {/* Search + New button: always visible when viewing the list */}
      {!(isCreating || editingId) && (
        <div className="px-4 py-2 border-b border-scripture-border/50 flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <MagnifyingGlassIcon size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-scripture-muted" aria-hidden />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search key words"
                aria-label="Search key words"
                className="!pl-10"
              />
            </div>
            <Button variant="primary" onClick={handleCreate} className="flex items-center gap-1.5">
              <PlusIcon size={16} weight="bold" aria-hidden />
              New
            </Button>
          </div>
        </div>
      )}

      {!simple && !(isCreating || editingId) && (
        <div className="flex-shrink-0 border-b border-scripture-border/40 font-ui">
          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(!filtersOpen)}
            className="flex min-h-[44px] w-full items-center gap-2 px-4 text-left text-sm font-medium text-scripture-muted transition-colors hover:text-scripture-text"
          >
            <DisclosureCaret open={filtersOpen} />
            Filters
            {(filterCategory !== 'all' || filterScope !== 'all') && (
              <span className="text-scripture-accent">on</span>
            )}
          </button>
          {filtersOpen && (
            <div className="space-y-3 px-4 pb-3">
              <FilterRow
                label="Category"
                options={CATEGORY_FILTERS}
                value={filterCategory}
                onChange={setFilterCategory}
              />
              <FilterRow
                label="Where it applies"
                options={SCOPE_FILTERS}
                value={filterScope}
                onChange={setFilterScope}
              />
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {confirmDeleteId && (
        <div className="fixed inset-0 bg-scripture-scrim/50 flex items-center justify-center z-50">
          <div className="bg-scripture-surface border border-scripture-border rounded-lg p-6 max-w-md mx-4 shadow-xl">
            <h3 className="text-lg font-semibold text-scripture-text mb-2">
              Delete Key Word?
            </h3>
            <p className="text-scripture-muted mb-6">
              Are you sure you want to delete this key word? This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={cancelDelete}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={confirmDelete}>
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center text-scripture-muted text-sm">
            Loading key words...
          </div>
        ) : (isCreating || editingId) && simple ? (
          <SimpleKeyWordEditor
            preset={editingId ? presets.find((p) => p.id === editingId) : undefined}
            initialWord={isCreating ? initialWord : undefined}
            onSave={handleSimpleSave}
            onCancel={handleCancel}
          />
        ) : isCreating || editingId ? (
          <KeyWordEditor
            preset={editingId ? presets.find((p) => p.id === editingId) : undefined}
            initialWord={isCreating ? initialWord : undefined}
            initialSymbol={isCreating ? initialSymbol : undefined}
            initialColor={isCreating ? initialColor : undefined}
            currentBook={currentBook}
            currentChapter={currentChapter}
            onSave={handleSave}
            onCancel={handleCancel}
          />
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4 custom-scrollbar">
            {filteredPresets.length === 0 ? (
              <div className="text-center py-8">
                {searchQuery || (!simple && (filterCategory !== 'all' || filterScope !== 'all')) ? (
                  <p className="text-scripture-muted text-sm">No key words match your filters</p>
                ) : (
                  <Button variant="primary" onClick={handleCreate}>
                    {simple ? 'Mark a Word' : 'Create Your First Key Word'}
                  </Button>
                )}
              </div>
            ) : (
              <KeywordListByScope 
                presets={filteredPresets.filter((p) => p.word)}
                simple={simple}
                onEdit={handleEdit}
                onDelete={handleDeleteClick}
                deletingId={deletingId}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Keyword List Grouped by Scope Component */
function KeywordListByScope({
  presets,
  simple,
  onEdit,
  onDelete,
  deletingId,
}: {
  presets: MarkingPreset[];
  simple: boolean;
  onEdit: (preset: MarkingPreset) => void;
  onDelete: (id: string) => void;
  deletingId: string | null;
}) {
  // Group presets by scope
  const grouped = useMemo(() => {
    const groups: {
      global: MarkingPreset[];
      book: Record<string, MarkingPreset[]>;
      chapter: Record<string, MarkingPreset[]>;
    } = {
      global: [],
      book: {},
      chapter: {},
    };

    presets.forEach(preset => {
      if (!preset.scopes || preset.scopes.length === 0) {
        groups.global.push(preset);
      } else if (preset.scopes.some(s => s.chapter !== undefined)) {
        // Chapter-scoped: group by first scope with a chapter
        const firstChapterScope = preset.scopes.find(s => s.chapter !== undefined)!;
        const key = `${firstChapterScope.book}:${firstChapterScope.chapter}`;
        if (!groups.chapter[key]) groups.chapter[key] = [];
        groups.chapter[key].push(preset);
      } else {
        // Book-scoped: group by first scope's book
        const firstBook = preset.scopes[0].book;
        if (!groups.book[firstBook]) groups.book[firstBook] = [];
        groups.book[firstBook].push(preset);
      }
    });

    return groups;
  }, [presets]);

  const bookName = (id: string) => getBookById(id)?.name || id;

  const sections = [
    { key: 'global', title: 'All books', presets: grouped.global },
    ...Object.entries(grouped.book)
      .map(([bookId, bookPresets]) => ({ key: `book-${bookId}`, title: bookName(bookId), presets: bookPresets }))
      .sort((a, b) => a.title.localeCompare(b.title)),
    ...Object.entries(grouped.chapter)
      .map(([key, chapterPresets]) => {
        const [bookId, chapter] = key.split(':');
        return { key: `chapter-${key}`, title: `${bookName(bookId)} ${chapter}`, presets: chapterPresets };
      })
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true })),
  ].filter(section => section.presets.length > 0);

  return (
    <>
      {sections.map(section => (
        <section key={section.key} aria-label={section.title} className="pt-4">
          <div className="flex items-baseline justify-between font-ui text-[13px] text-scripture-muted">
            <h3 className="font-semibold">{section.title}</h3>
            <span>{section.presets.length}</span>
          </div>
          <div className="divide-y divide-scripture-border/40">
            {section.presets.map((preset) => (
              <KeyWordRow
                key={preset.id}
                preset={preset}
                simple={simple}
                onEdit={() => onEdit(preset)}
                onDelete={() => onDelete(preset.id)}
                isDeleting={deletingId === preset.id}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

/** One key word: its mark, the word, and what it matches. Tapping it edits it. */
function KeyWordRow({
  preset,
  simple,
  onEdit,
  onDelete,
  isDeleting,
}: {
  preset: MarkingPreset;
  simple: boolean;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting?: boolean;
}) {
  const { studies } = useStudyStore();
  const categoryInfo = KEY_WORD_CATEGORIES[preset.category || 'custom'];
  const color = preset.highlight?.color ? markInk(preset.highlight.color) : undefined;
  const study = preset.studyId ? studies.find(s => s.id === preset.studyId) : null;

  const variants = preset.variants?.map(v => {
    if (typeof v === 'string') return v;
    if (!v.bookScope) return v.text;
    const bookName = getBookById(v.bookScope)?.name || v.bookScope;
    return `${v.text} (${bookName}${v.chapterScope ? ` ${v.chapterScope}` : ''})`;
  }).join(', ');
  const details = [
    !simple && categoryInfo.label,
    variants,
    // The section heading already gives the first scope.
    (preset.scopes?.length ?? 0) > 1 && scopeLabel(preset.scopes),
    study && `${study.name} study`,
    preset.caseSensitive && 'Case sensitive',
    preset.usageCount > 0 && `Used ${preset.usageCount} time${preset.usageCount !== 1 ? 's' : ''}`,
  ].filter(Boolean).join(' · ');

  return (
    <div className="flex items-center gap-1 font-ui">
      <button
        type="button"
        onClick={onEdit}
        disabled={isDeleting}
        className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2 text-left"
      >
        <span
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-scripture-elevated"
          style={{ color }}
        >
          {preset.symbol
            ? <SymbolIcon symbol={preset.symbol} size={20} />
            : <span className="h-4 w-4 rounded-full bg-current" />}
        </span>
        <span className="min-w-0">
          <span className="block font-medium text-scripture-text">{preset.word}</span>
          {details && <span className="block text-[13px] text-scripture-muted">{details}</span>}
          {preset.description && <span className="block text-[13px] text-scripture-text">{preset.description}</span>}
        </span>
      </button>
      <EditDeleteMenu name={preset.word ?? 'this key word'} onEdit={onEdit} onDelete={onDelete} disabled={isDeleting} />
    </div>
  );
}

/** Simple-mode editor: word, marking style and color only. */
function SimpleKeyWordEditor({
  preset,
  initialWord,
  onSave,
  onCancel,
}: {
  preset?: MarkingPreset;
  initialWord?: string;
  onSave: (data: { word: string; style: SimpleMarkingStyle; color: HighlightColor }) => void;
  onCancel: () => void;
}) {
  const [word, setWord] = useState(initialWord || preset?.word || '');
  const [style, setStyle] = useState<SimpleMarkingStyle>(() => {
    const current = preset?.highlight?.style;
    return current === 'underline' || current === 'textColor' ? current : 'highlight';
  });
  const [color, setColor] = useState<HighlightColor>(() => preset?.highlight?.color ?? getRandomHighlightColor());

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!word.trim()) {
      toast.error('Please enter a word or phrase');
      return;
    }
    onSave({ word: word.trim(), style, color });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar pb-2">
        <Input
          type="text"
          label="Word or Phrase"
          value={word}
          onChange={(e) => setWord(e.target.value)}
          required
        />
        <div>
          <Label helpText="across every match in the chapter">Marking</Label>
          <SegmentedControl<SimpleMarkingStyle>
            options={SIMPLE_STYLE_OPTIONS}
            value={style}
            onChange={setStyle}
            columns={3}
            ariaLabel="Word marking"
          />
        </div>
        <ColorAccordion color={color} onSelect={(c) => c && setColor(c)} allowNone={false} />
      </div>
      <div className="flex-shrink-0 p-4 border-t border-scripture-border/50 flex justify-center sm:justify-end gap-3 bg-scripture-surface z-10">
        <Button variant="ghost" onClick={onCancel} className="min-w-[120px]">
          Cancel
        </Button>
        <Button variant="primary" type="submit" className="min-w-[120px]">
          Save
        </Button>
      </div>
    </form>
  );
}

/** Key Word Editor Component */
function KeyWordEditor({
  preset,
  initialWord,
  initialSymbol,
  initialColor,
  currentBook,
  currentChapter,
  onSave,
  onCancel,
}: {
  preset?: MarkingPreset;
  initialWord?: string;
  initialSymbol?: SymbolKey;
  initialColor?: HighlightColor;
  currentBook?: string;
  currentChapter?: number;
  onSave: (data: {
    word: string;
    variants: Variant[];
    symbol?: SymbolKey;
    color?: HighlightColor;
    marking: MarkingStyle;
    category: KeyWordCategory;
    description: string;
    autoSuggest: boolean;
    scopes?: PresetScope[];
    studyId?: string;
    caseSensitive?: boolean;
  }) => void;
  onCancel: () => void;
}) {
  const [word, setWord] = useState(initialWord || preset?.word || '');
  const [variants, setVariants] = useState<Variant[]>(() => {
    // Convert preset variants to Variant[] format, handling backwards compatibility
    if (!preset?.variants) return [];
    return preset.variants.map(v => typeof v === 'string' ? { text: v } : v);
  });
  const [symbol, setSymbol] = useState<SymbolKey | undefined>(initialSymbol ?? preset?.symbol);
  const [color, setColor] = useState<HighlightColor | undefined>(preset?.highlight?.color ?? (preset ? initialColor : getRandomHighlightColor()));
  const recentSymbols = useAnnotationStore(s => s.preferences.recentSymbols);
  const defaultMultiWordMarking = useAnnotationStore(s => s.defaultMultiWordMarking);

  // Marking decoration drawn across the word/phrase. New keywords default by word shape:
  // single-word → none, multi-word → the user's defaultMultiWordMarking setting.
  const [marking, setMarking] = useState<MarkingStyle>(() => {
    if (preset) {
      const s = preset.highlight?.style;
      return s === 'underline' || s === 'highlight' ? s : 'none';
    }
    return isMultiWordText(initialWord || '') ? defaultMultiWordMarking : 'none';
  });
  const [markingTouched, setMarkingTouched] = useState(false);

  // Re-derive the default marking when the keyword's shape changes (new keyword only, until
  // the user picks one manually) using the sanctioned "adjust state during render" pattern.
  // The marking applies to every match, so a multi-word PRIMARY word OR any multi-word
  // variant counts as multi-word → the user's default setting; otherwise none.
  const isMultiWordKeyword = isMultiWordText(word) || variants.some(v => isMultiWordText(v.text));
  const [prevMultiWord, setPrevMultiWord] = useState(isMultiWordKeyword);
  if (isMultiWordKeyword !== prevMultiWord) {
    setPrevMultiWord(isMultiWordKeyword);
    if (!preset && !markingTouched) {
      setMarking(isMultiWordKeyword ? defaultMultiWordMarking : 'none');
    }
  }

  // Update word when initialWord changes (e.g., new selection made)
  useEffect(() => {
    if (initialWord && !preset) {
      queueMicrotask(() => setWord(initialWord));
    }
  }, [initialWord, preset]);

  // Update symbol and color when initial values change
  useEffect(() => {
    if (initialSymbol !== undefined && !preset) {
      queueMicrotask(() => setSymbol(initialSymbol));
    }
  }, [initialSymbol, preset]);

  // Don't sync initialColor for new presets — we use a random color instead
  const studies = useStudyStore(s => s.studies);
  const activeStudyId = useEffectiveStudyId();
  
  const [category, setCategory] = useState<KeyWordCategory>(preset?.category || 'custom');
  const [description, setDescription] = useState(preset?.description || '');
  const [autoSuggest, setAutoSuggest] = useState(preset?.autoSuggest ?? true);
  const [caseSensitive, setCaseSensitive] = useState(preset?.caseSensitive ?? false);
  
  // Default to active study if creating new keyword (not editing)
  const [studyId, setStudyId] = useState<string | undefined>(
    preset?.studyId || (preset ? undefined : activeStudyId || undefined)
  );
  
  const [scopes, setScopes] = useState<PresetScope[]>(() => {
    if (preset?.scopes && preset.scopes.length > 0) return [...preset.scopes];
    // New keyword: default to current book scope
    if (!preset && currentBook) return [{ book: currentBook }];
    return [];
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!word.trim()) {
      toast.error('Please enter a word or phrase');
      return;
    }

    // Trim and filter out empty variants
    const validVariants = variants
      .map(v => ({ ...v, text: v.text.trim() }))
      .filter(v => v.text.length > 0);

    if (symbol) {
      useAnnotationStore.getState().addRecentSymbol(symbol);
    }

    onSave({
      word: word.trim(),
      variants: validVariants,
      symbol,
      color,
      marking,
      category,
      description: description.trim(),
      autoSuggest,
      scopes: scopes.length > 0 ? scopes : undefined,
      studyId: studyId || undefined,
      caseSensitive: caseSensitive || undefined,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
      {/* Scrollable fields */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar pb-2">
        <Input
          type="text"
          label="Word or Phrase"
          value={word}
          onChange={(e) => setWord(e.target.value)}
          required
        />

        <div>
          <Label>Also Matches</Label>
          <div className="space-y-2">
            {variants.map((variant, index) => (
              <VariantEditor
                key={index}
                variant={variant}
                index={index}
                currentBook={currentBook}
                currentChapter={currentChapter}
                onChange={(updated) => {
                  const newVariants = [...variants];
                  newVariants[index] = updated;
                  setVariants(newVariants);
                }}
                onRemove={() => {
                  setVariants(variants.filter((_, i) => i !== index));
                }}
              />
            ))}
            <Button
              type="button"
              variant="secondary"
              className="w-full sm:w-auto"
              onClick={() => setVariants([...variants, { text: '' }])}
            >
              + Add a Match
            </Button>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <Label helpText="across the word or phrase">Marking</Label>
            <SegmentedControl<MarkingStyle>
              options={MARKING_STYLE_OPTIONS}
              value={marking}
              onChange={(val) => {
                setMarking(val);
                setMarkingTouched(true);
                if (val !== 'none' && !color) setColor(getRandomHighlightColor());
              }}
              columns={3}
              ariaLabel="Word marking"
            />
          </div>

          <div>
            <ColorAccordion color={color} onSelect={setColor} />
          </div>

          <div>
            <Label>Symbol</Label>
            {recentSymbols.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-1.5 mb-2">
                <span className="text-xs text-scripture-muted font-ui w-full">Recent</span>
                {recentSymbols.map(key => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSymbol(key);
                      setCategory(getCategoryForSymbol(key));
                      if (!color) setColor(getRandomHighlightColor());
                    }}
                    className={`w-11 h-11 rounded-xl text-lg flex items-center justify-center transition-all
                      ${symbol === key ? 'bg-scripture-accent text-scripture-onAccent ring-2 ring-scripture-text ring-offset-2 ring-offset-scripture-surface' : 'bg-scripture-elevated text-scripture-text hover:bg-scripture-border'}`}
                    title={key}
                  >
                    <SymbolIcon symbol={key} size={18} color={color && symbol !== key ? markInk(color) : undefined} />
                  </button>
                ))}
              </div>
            )}
            <SymbolGrid
              symbol={symbol}
              previewColor={color ? markInk(color) : undefined}
              onSelect={(key) => {
                if (key === undefined) {
                  setSymbol(undefined);
                } else {
                  setSymbol(key);
                  setCategory(getCategoryForSymbol(key));
                  if (!color) setColor(getRandomHighlightColor());
                }
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DropdownSelect
            label="Category"
            value={category}
            onChange={(val) => setCategory(val as KeyWordCategory)}
            options={Object.entries(KEY_WORD_CATEGORIES).map(([key, info]) => ({
              value: key,
              label: info.label
            }))}
            placeholder="Select a category..."
          />
          <DropdownSelect
            label="Study (Optional)"
            value={studyId || ''}
            onChange={(val) => setStudyId(val || undefined)}
            helpText="Assign to a specific study"
            options={[
              { value: '', label: 'All Studies' },
              ...studies.map(study => ({
                value: study.id,
                label: study.name
              }))
            ]}
            placeholder="Select a study..."
          />
        </div>

        <Checkbox
          id="autoSuggest"
          label="Auto-suggest when selecting matching text"
          checked={autoSuggest}
          onChange={(e) => setAutoSuggest(e.target.checked)}
        />

        <Checkbox
          id="caseSensitive"
          label="Case sensitive (e.g., &quot;God&quot; won't match &quot;god&quot;)"
          checked={caseSensitive}
          onChange={(e) => setCaseSensitive(e.target.checked)}
        />

        <div className="border-t border-scripture-border/30 mt-4 pt-4">
          <label className="block text-sm font-ui text-scripture-text mb-2">
            Scope
          </label>
          {scopes.length === 0 ? (
            <p className="text-sm text-scripture-muted mb-2">Matches in all books</p>
          ) : (
            <div className="space-y-2 mb-2">
              {scopes.map((scope, index) => {
                const bookInfo = scope.book ? getBookById(scope.book) : null;
                const maxChapter = bookInfo?.chapters;
                return (
                  <div key={index} className="flex items-end gap-2">
                    <div className="flex-1">
                      <DropdownSelect
                        label={index === 0 ? 'Book' : undefined}
                        value={scope.book}
                        onChange={(val) => {
                          const updated = [...scopes];
                          updated[index] = { book: val };
                          setScopes(updated);
                        }}
                        options={[
                          { value: '', label: 'Select a book...' },
                          ...BIBLE_BOOKS.map(book => ({
                            value: book.id,
                            label: book.name,
                          }))
                        ]}
                        placeholder="Select a book..."
                      />
                    </div>
                    <div className="w-20">
                      <Input
                        type="number"
                        label={index === 0 ? 'Ch.' : undefined}
                        value={scope.chapter ?? ''}
                        onChange={(e) => {
                          const updated = [...scopes];
                          const val = e.target.value ? parseInt(e.target.value) : undefined;
                          if (val !== undefined && maxChapter) {
                            updated[index] = { ...scope, chapter: Math.min(Math.max(1, val), maxChapter) };
                          } else if (val !== undefined) {
                            updated[index] = { ...scope, chapter: Math.max(1, val) };
                          } else {
                            updated[index] = { book: scope.book };
                          }
                          setScopes(updated);
                        }}
                        min={1}
                        max={maxChapter}
                        placeholder="All"
                      />
                    </div>
                    <IconButton
                      icon={XIcon}
                      label="Remove scope"
                      onClick={() => setScopes(scopes.filter((_, i) => i !== index))}
                    />
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setScopes([...scopes, { book: currentBook || '' }])}
            >
              + Add Scope
            </Button>
            {scopes.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setScopes([])}
              >
                Match in All Books
              </Button>
            )}
          </div>
        </div>

        <Textarea
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
        />

        {/* Dismissed matches (only show when editing existing preset) */}
        {preset && <DismissedMatches presetId={preset.id} />}

        {/* Extra padding at bottom to ensure last field is scrollable above save button */}
        <div className="h-4"></div>
      </div>

      {/* Sticky Save/Cancel bar — always visible at bottom */}
      <div className="flex-shrink-0 p-4 border-t border-scripture-border/50 flex justify-center sm:justify-end gap-3 bg-scripture-surface z-10">
        <Button variant="ghost" onClick={onCancel} className="min-w-[120px]">
          Cancel
        </Button>
        <Button variant="primary" type="submit" className="min-w-[120px]">
          Save
        </Button>
      </div>
    </form>
  );
}

/** Variant Editor Component - Edit individual variant with optional scope */
function VariantEditor({
  variant,
  index,
  currentBook,
  currentChapter,
  onChange,
  onRemove,
}: {
  variant: Variant;
  index: number;
  currentBook?: string;
  currentChapter?: number;
  onChange: (variant: Variant) => void;
  onRemove: () => void;
}) {
  const scopeType: 'global' | 'book' | 'chapter' =
    variant.chapterScope !== undefined ? 'chapter' :
    variant.bookScope ? 'book' : 'global';
  const bookScope = variant.bookScope ?? '';
  const chapterScope = variant.chapterScope ?? 1;

  const scopeName = `variant-scope-${index}`;
  const bookOptions = [
    { value: '', label: 'Select a book...' },
    ...BIBLE_BOOKS.map(book => ({ value: book.id, label: book.name })),
  ];

  const setScopeType = (next: 'global' | 'book' | 'chapter') => {
    if (next === 'global') {
      onChange({ text: variant.text });
    } else if (next === 'book') {
      onChange({
        text: variant.text,
        bookScope: variant.bookScope || currentBook || '',
      });
    } else {
      onChange({
        text: variant.text,
        bookScope: variant.bookScope || currentBook || '',
        chapterScope: variant.chapterScope ?? currentChapter ?? 1,
      });
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <Input
            type="text"
            value={variant.text}
            onChange={(e) => onChange({ ...variant, text: e.target.value })}
            placeholder="Matching word"
          />
        </div>
        <div className="flex items-center gap-3 text-xs">
          {(['global', 'book', 'chapter'] as const).map(opt => (
            <label key={opt} className="flex items-center gap-1 text-scripture-text cursor-pointer">
              <input
                type="radio"
                name={scopeName}
                value={opt}
                checked={scopeType === opt}
                onChange={() => setScopeType(opt)}
                className="w-3 h-3"
              />
              <span className="capitalize">{opt === 'global' ? 'all books' : opt}</span>
            </label>
          ))}
        </div>
        <IconButton icon={XIcon} label="Remove match" onClick={onRemove} />
      </div>
      {scopeType === 'book' && (
        <DropdownSelect
          value={bookScope}
          onChange={(val) => onChange({ ...variant, bookScope: val })}
          options={bookOptions}
          placeholder="Select a book..."
        />
      )}
      {scopeType === 'chapter' && (
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <DropdownSelect
            value={bookScope}
            onChange={(val) => {
              const bookInfo = val ? getBookById(val) : undefined;
              const clampedChapter = bookInfo && chapterScope > bookInfo.chapters ? 1 : chapterScope;
              onChange({ ...variant, bookScope: val, chapterScope: clampedChapter });
            }}
            options={bookOptions}
            placeholder="Select a book..."
          />
          <Input
            type="number"
            value={chapterScope}
            onChange={(e) => {
              const parsed = parseInt(e.target.value) || 1;
              const bookInfo = bookScope ? getBookById(bookScope) : undefined;
              const next = bookInfo
                ? Math.min(Math.max(1, parsed), bookInfo.chapters)
                : parsed;
              onChange({ ...variant, chapterScope: next });
            }}
            min="1"
            max={bookScope ? getBookById(bookScope)?.chapters : undefined}
            className="w-20"
          />
        </div>
      )}
    </div>
  );
}

/** Dismissed Matches — shows exclusions for a preset with restore buttons */
function DismissedMatches({ presetId }: { presetId: string }) {
  const { exclusions, removeExclusion } = useKeywordExclusionStore();
  const presetExclusions = exclusions.filter(e => e.presetId === presetId);

  if (presetExclusions.length === 0) return null;

  return (
    <div className="border-t border-scripture-border/30 mt-4 pt-4">
      <label className="block text-sm font-ui text-scripture-text mb-2">
        Dismissed matches ({presetExclusions.length})
      </label>
      <div className="space-y-1.5">
        {presetExclusions.map(ex => {
          const bookInfo = getBookById(ex.book);
          const bookName = bookInfo?.name || ex.book;
          return (
            <div key={ex.id} className="flex items-center justify-between gap-2 px-3 py-1.5 bg-scripture-elevated rounded-lg text-sm">
              <span className="text-scripture-muted">
                &ldquo;{ex.matchedText}&rdquo; in {bookName} {ex.chapter}:{ex.verse}
              </span>
              <button
                type="button"
                onClick={() => removeExclusion(ex.id)}
                className="text-xs text-scripture-accent hover:text-scripture-text transition-colors"
              >
                Restore
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SymbolGrid({ symbol, previewColor, onSelect }: { symbol: SymbolKey | undefined; previewColor?: string; onSelect: (key: SymbolKey | undefined) => void }) {
  const [showLetters, setShowLetters] = useState(false);
  const symbolsHeaderRef = useRef<HTMLButtonElement>(null);
  const lettersHeaderRef = useRef<HTMLButtonElement>(null);

  const toggleSection = useCallback(() => {
    setShowLetters(prev => {
      const next = !prev;
      // After the section expands, bring its header to the top of the scroll
      // container so the user doesn't have to scroll to find the reopened grid.
      queueMicrotask(() => {
        const target = next ? lettersHeaderRef.current : symbolsHeaderRef.current;
        target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
      return next;
    });
  }, []);

  const allKeys = Object.keys(SYMBOLS) as SymbolKey[];
  const letterEntries = allKeys.filter((key) => key.startsWith('letter'));
  const numberEntries = allKeys.filter((key) => key.startsWith('number'));

  const renderButton = useCallback((key: SymbolKey) => {
    const isLetterOrNumber = isLetterOrNumberSymbol(key);
    return (
      <button
        key={key}
        type="button"
        onClick={() => onSelect(key)}
        className={`${isLetterOrNumber ? 'w-11 h-11' : 'w-20 h-12 px-1.5 flex-col gap-0'} rounded-lg flex items-center justify-center transition-all
          ${symbol === key ? 'bg-scripture-accent text-scripture-onAccent ring-2 ring-scripture-text ring-offset-2 ring-offset-scripture-surface' : 'bg-scripture-elevated text-scripture-text hover:bg-scripture-border'}`}
        title={SYMBOL_LABELS[key]}
      >
        <SymbolIcon symbol={key} size={isLetterOrNumber ? 18 : 20} color={symbol === key ? undefined : previewColor} />
        {!isLetterOrNumber && (
          <span className="text-[11px] leading-tight font-ui">
            {SYMBOL_LABELS[key]}
          </span>
        )}
      </button>
    );
  }, [symbol, onSelect, previewColor]);

  return (
    <div className="space-y-3 mt-1.5">
      {/* Symbols section */}
      <div>
        <button
          ref={symbolsHeaderRef}
          type="button"
          onClick={toggleSection}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg min-h-[44px] text-sm font-ui text-scripture-text font-medium bg-scripture-elevated hover:bg-scripture-border transition-colors"
        >
          <span>Symbols</span>
          <DisclosureCaret open={!showLetters} />
        </button>
        {!showLetters && (
          <div className="space-y-3 mt-1.5">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onSelect(undefined)}
                className={`w-20 h-12 px-1.5 rounded-lg flex flex-col items-center justify-center gap-0 transition-all
                  ${!symbol ? 'bg-scripture-accent text-scripture-onAccent ring-2 ring-scripture-text ring-offset-2 ring-offset-scripture-surface' : 'bg-scripture-elevated text-scripture-muted hover:bg-scripture-border'}`}
                title="None"
              >
                <span className="text-lg leading-none">—</span>
                <span className="text-[11px] leading-tight font-ui">None</span>
              </button>
            </div>
            {SYMBOL_CATEGORIES.map(category => (
              <div key={category.name}>
                <div className="text-[13px] font-ui font-medium text-scripture-muted mb-1.5">
                  {category.name}
                </div>
                <div className="flex flex-wrap gap-2">
                  {[...category.symbols]
                    .sort((a, b) => SYMBOL_LABELS[a].localeCompare(SYMBOL_LABELS[b]))
                    .map(key => renderButton(key))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Letters & Numbers section */}
      <div>
        <button
          ref={lettersHeaderRef}
          type="button"
          onClick={toggleSection}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg min-h-[44px] text-sm font-ui text-scripture-text font-medium bg-scripture-elevated hover:bg-scripture-border transition-colors"
        >
          <span>Letters & Numbers</span>
          <DisclosureCaret open={showLetters} />
        </button>
        {showLetters && (
          <div className="flex flex-wrap gap-2 mt-1.5">
            {letterEntries.map((key) => renderButton(key))}
            {numberEntries.map((key) => renderButton(key))}
          </div>
        )}
      </div>
    </div>
  );
}

function ColorAccordion({ color, onSelect, allowNone = true }: { color: HighlightColor | undefined; onSelect: (c: HighlightColor | undefined) => void; allowNone?: boolean }) {
  const [open, setOpen] = useState(true);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-3 py-2 rounded-lg min-h-[44px] text-sm font-ui text-scripture-text font-medium bg-scripture-elevated hover:bg-scripture-border transition-colors"
      >
        <span className="flex items-center gap-2">
          Color
          {!open && color && (
            <span className="w-4 h-4 rounded" style={{ backgroundColor: getHighlightColorHex(color) }} />
          )}
        </span>
        <DisclosureCaret open={open} />
      </button>
      {open && (
        <div className="flex flex-wrap gap-2 mt-1.5">
          {allowNone && (
          <button
            type="button"
            onClick={() => onSelect(undefined)}
            className={`w-11 h-11 rounded-xl flex items-center justify-center text-xs font-medium transition-all border border-scripture-border/50
              ${!color ? 'bg-scripture-accent text-scripture-onAccent ring-2 ring-scripture-text ring-offset-2 ring-offset-scripture-surface' : 'bg-scripture-elevated text-scripture-muted hover:bg-scripture-border'}`}
            title="No color"
          >
            —
          </button>
          )}
          {HIGHLIGHT_COLORS_SORTED.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              className={`w-11 h-11 rounded-xl border-2 transition-all flex-shrink-0
                ${color === key ? 'ring-2 ring-scripture-text ring-offset-2 ring-offset-scripture-surface scale-110' : 'border-transparent hover:scale-105'}`}
              style={{ backgroundColor: HIGHLIGHT_COLORS[key] }}
              title={key}
              aria-label={key}
            />
          ))}
        </div>
      )}
    </div>
  );
}

