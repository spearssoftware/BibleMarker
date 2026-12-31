import { useState } from 'react';
import { useBibleStore } from '@/stores/bibleStore';
import { formatOsisRef, parseOsisRef } from '@/types';

interface VerseRefListProps {
  refs: string[];
  maxVisible?: number;
  /** False where a heading already names the book. */
  withBook?: boolean;
}

export function VerseRefList({ refs, maxVisible = 10, withBook = true }: VerseRefListProps) {
  const [showAll, setShowAll] = useState(false);
  const { navigateToVerse } = useBibleStore();

  const visible = showAll ? refs : refs.slice(0, maxVisible);
  const hasMore = refs.length > maxVisible;

  const handleClick = (ref: string) => {
    const parsed = parseOsisRef(ref);
    if (!parsed || !parsed.verse) return;
    navigateToVerse(parsed.book, parsed.chapter, parsed.verse, true);
  };

  if (refs.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {visible.map((ref) => (
        <button
          key={ref}
          onClick={() => handleClick(ref)}
          aria-label={withBook ? undefined : formatOsisRef(ref)}
          className="min-h-[36px] rounded-full bg-scripture-elevated px-3.5 font-ui text-sm text-scripture-accent transition-colors hover:bg-scripture-border/50"
        >
          {formatOsisRef(ref, { withBook })}
        </button>
      ))}
      {hasMore && !showAll && (
        <button
          onClick={() => setShowAll(true)}
          className="min-h-[36px] rounded-full px-3.5 font-ui text-sm font-medium text-scripture-accent"
        >
          Show all {refs.length}
        </button>
      )}
    </div>
  );
}
