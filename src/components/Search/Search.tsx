/**
 * Search Component
 * 
 * Search bar and results display for searching Bible text, notes, and annotations.
 */

import { BookOpenIcon, HighlighterIcon, MagnifyingGlassIcon, NoteIcon, NotePencilIcon, TextHIcon, XIcon, type Icon } from '@phosphor-icons/react';
import { useState, useEffect, useRef } from 'react';
import { useBibleStore } from '@/stores/bibleStore';
import { searchAll, type SearchResult, type SearchScope } from '@/lib/search';
import { getBookById } from '@/types';
import { useModal } from '@/hooks/useModal';
import { ModalBackdrop, IconButton } from '@/components/shared';
import { Z_INDEX } from '@/lib/modalConstants';
import { useIsStudyMode } from '@/lib/appMode';

type DisplayScope = SearchScope;

interface SearchProps {
  onClose: () => void;
  onNavigate: (book: string, chapter: number, verse?: number) => void;
}

const RESULT_ICONS: Record<SearchResult['type'], Icon> = {
  verse: BookOpenIcon,
  note: NoteIcon,
  keyword: HighlighterIcon,
  heading: TextHIcon,
  'chapter-title': TextHIcon,
  observation: NotePencilIcon,
};

export function Search({ onClose, onNavigate }: SearchProps) {
  const { currentModuleId, currentBook, currentChapter } = useBibleStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const isStudyMode = useIsStudyMode();
  const [selectedScope, setScope] = useState<DisplayScope>('all');
  // Keyword results open the Analyze panel, which exists only in Study.
  const scope: DisplayScope = !isStudyMode && selectedScope === 'keywords' ? 'all' : selectedScope;
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  
  // Get book name for chapter scope display
  const bookInfo = getBookById(currentBook);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Search when query or scope changes
  useEffect(() => {
    const timeoutId = setTimeout(async () => {
      if (query.trim()) {
        setIsSearching(true);
        try {
          const searchResults = await searchAll(
            query,
            scope as SearchScope,
            currentModuleId || undefined,
            100,
            scope === 'chapter' ? currentBook : undefined,
            scope === 'chapter' ? currentChapter : undefined
          );
          setResults(isStudyMode ? searchResults : searchResults.filter(r => r.type !== 'keyword'));
          setSelectedIndex(0);
        } catch (error) {
          console.error('Search error:', error);
          setResults([]);
        } finally {
          setIsSearching(false);
        }
      } else {
        setResults([]);
      }
    }, 300); // Debounce search

    return () => clearTimeout(timeoutId);
  }, [query, scope, isStudyMode, currentModuleId, currentBook, currentChapter]);

  const scrollToSelected = () => {
    const selectedElement = resultsRef.current?.querySelector(`[data-result-index="${selectedIndex}"]`);
    if (selectedElement) {
      selectedElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  };

  const handleSelectResult = (result: SearchResult) => {
    if (result.type === 'keyword' && result.keywordWord) {
      onClose();
      window.dispatchEvent(new CustomEvent('openAnalyzeTools', {
        detail: { tab: 'themes', themeSearchTerm: result.keywordWord }
      }));
      return;
    }
    if (result.book && result.chapter > 0) {
      onNavigate(result.book, result.chapter, result.verse > 0 ? result.verse : undefined);
    }
    onClose();
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, results.length - 1));
        scrollToSelected();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
        scrollToSelected();
      } else if (e.key === 'Enter' && results.length > 0) {
        e.preventDefault();
        handleSelectResult(results[selectedIndex]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- handleSelectResult/scrollToSelected stable; key handler only needs results/selectedIndex
  }, [results, selectedIndex, onClose]);

  const { handleBackdropClick } = useModal({
    isOpen: true,
    onClose,
    lockScroll: true,
    handleEscape: true,
    initialFocusRef: inputRef,
  });

  const highlightText = (text: string, query: string): React.ReactNode => {
    if (!query.trim()) return text;
    
    const normalizedQuery = query.toLowerCase();
    const lowerText = text.toLowerCase();
    const index = lowerText.indexOf(normalizedQuery);
    
    if (index === -1) return text;
    
    return (
      <>
        {text.substring(0, index)}
        <mark className="bg-scripture-warningBg/60 text-scripture-text font-semibold">
          {text.substring(index, index + query.length)}
        </mark>
        {text.substring(index + query.length)}
      </>
    );
  };


  return (
    <>
      {/* Backdrop */}
      <ModalBackdrop onClick={handleBackdropClick} zIndex={Z_INDEX.BACKDROP} />
      
      {/* Search Panel - bottom sheet style for mobile consistency */}
      <div 
        className="fixed top-[60px] left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-lg
                   bg-scripture-surface rounded-2xl shadow-modal dark:shadow-modal-dark animate-slide-down 
                   max-h-[80vh] flex flex-col mt-safe-top"
        style={{ zIndex: Z_INDEX.MODAL }}
        role="dialog"
        aria-label="Search Bible and notes"
        aria-modal="true"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-scripture-border/30 flex-shrink-0">
          <h2 className="text-lg font-semibold text-scripture-text">Search</h2>
          <IconButton icon={XIcon} label="Close" onClick={onClose} className="-mr-2" />
        </div>
        
        {/* Search input */}
        <div className="p-4 border-b border-scripture-border/30 flex-shrink-0">
          <div className="relative">
            <label htmlFor="search-input" className="sr-only">
              Search Bible, notes, or enter verse reference
            </label>
            <input
              id="search-input"
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search, or type a reference"
              className="w-full px-4 py-2.5 pl-10 rounded-xl bg-scripture-bg border border-scripture-border/50
                       text-scripture-text placeholder-scripture-muted focus:outline-none focus:ring-2
                       focus:ring-scripture-accent focus:border-transparent"
              aria-label="Search input"
            />
            <MagnifyingGlassIcon size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-scripture-muted" aria-hidden />
          </div>

          {/* Scope selector */}
          <div className="flex items-baseline gap-2 mt-3 flex-wrap">
            {(['all', 'bible', 'keywords', 'headings', 'notes', 'observations', 'chapter'] as const)
              .filter((s) => isStudyMode || s !== 'keywords')
              .map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                className={`min-h-[36px] rounded-full px-3.5 font-ui text-sm transition-colors
                          ${scope === s
                            ? 'bg-scripture-accent text-scripture-onAccent'
                            : 'bg-scripture-elevated text-scripture-text hover:bg-scripture-border/50'}`}
                aria-label={`Search in ${s === 'all' ? 'all' : s === 'chapter' ? `${bookInfo?.name || currentBook} ${currentChapter}` : s}`}
                aria-pressed={scope === s}
              >
                {s === 'all' ? 'All'
                  : s === 'bible' ? 'Bible'
                  : s === 'keywords' ? 'Key words'
                  : s === 'headings' ? 'Headings'
                  : s === 'notes' ? 'Notes'
                  : s === 'observations' ? 'Study'
                  : `${bookInfo?.name || currentBook} ${currentChapter}`}
              </button>
            ))}
          </div>
        </div>

        {/* Results */}
        <div 
          ref={resultsRef}
          className="overflow-y-auto flex-1 custom-scrollbar"
        >
          {isSearching ? (
            <div className="p-8 flex flex-col items-center justify-center gap-3">
              <div className="w-6 h-6 border-2 border-scripture-border border-t-scripture-accent rounded-full animate-spin"></div>
              <div className="text-scripture-muted text-sm">Searching...</div>
            </div>
          ) : results.length === 0 && query.trim() ? (
            <div className="p-8 text-center text-scripture-muted text-sm">
              No results found
            </div>
          ) : results.length > 0 ? (
            <div className="px-3 py-2">
              <div className="text-[13px] text-scripture-muted font-ui mb-2 px-2">
                {results.length} result{results.length !== 1 ? 's' : ''} found
              </div>
              {results.map((result, index) => {
                const bookInfo = getBookById(result.book);
                const isSelected = index === selectedIndex;
                const ResultIcon = RESULT_ICONS[result.type];
                
                return (
                  <button
                    key={`${result.type}-${result.book}-${result.chapter}-${result.verse}-${index}`}
                    data-result-index={index}
                    onClick={() => handleSelectResult(result)}
                    className={`w-full rounded-xl px-2 py-3 text-left transition-colors
                              ${isSelected ? 'bg-scripture-accent/15' : 'hover:bg-scripture-elevated'}`}
                    aria-label={result.type === 'keyword' ? `${result.keywordWord} key word` : `${bookInfo?.name || result.book} ${result.chapter}:${result.verse} - ${result.type}`}
                    aria-selected={isSelected}
                  >
                    <div className="flex items-start gap-3">
                      <ResultIcon size={20} className="mt-0.5 flex-shrink-0 text-scripture-muted" aria-hidden />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          {result.type === 'keyword' ? (
                            <span className="font-medium text-scripture-text text-sm">
                              {highlightText(result.keywordWord || result.text, query)}
                            </span>
                          ) : result.book ? (
                            <span className="font-medium text-scripture-text text-sm">
                              {bookInfo?.name || result.book} {result.chapter}{result.verse > 0 ? `:${result.verse}` : ''}
                            </span>
                          ) : null}
                          <span className="text-[13px] text-scripture-muted">
                            {result.subType || (result.type === 'keyword' ? 'key word' : result.type.replace('-', ' '))}
                          </span>
                          {result.type === 'keyword' && result.context && (
                            <span className="text-xs text-scripture-muted">· {result.context}</span>
                          )}
                        </div>
                        {result.type === 'keyword' ? (
                          result.text !== result.keywordWord && (
                            <p className="text-sm text-scripture-muted leading-relaxed line-clamp-2">
                              {highlightText(result.text, query)}
                            </p>
                          )
                        ) : (
                          <p className="text-sm text-scripture-text leading-relaxed line-clamp-2">
                            {result.context
                              ? highlightText(result.context, query)
                              : highlightText(result.text, query)}
                          </p>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center text-scripture-muted text-sm">
              Search the Bible and your notes, or type a reference like John 15:5.
            </div>
          )}
        </div>

        {/* Footer hint */}
        {results.length > 0 && (
          <div className="px-4 py-2 border-t border-scripture-border/30 hidden text-xs text-scripture-muted font-ui text-center flex-shrink-0 [@media(hover:hover)]:block">
            Use ↑↓ to navigate, Enter to select, Esc to close
          </div>
        )}
      </div>
    </>
  );
}
