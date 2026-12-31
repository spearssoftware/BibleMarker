/**
 * Chapter Title Creator Component
 * 
 * Inline form for creating a new chapter title.
 */

import { CheckIcon, XIcon } from '@phosphor-icons/react';
import { useState, useRef, useEffect } from 'react';
import type { InlineDraft } from '@/hooks/useInlineDrafts';

interface ChapterTitleCreatorProps {
  draft: InlineDraft;
  onSave: (title: string) => void;
  onCancel: () => void;
}

export function ChapterTitleCreator({ 
  draft,
  onSave, 
  onCancel 
}: ChapterTitleCreatorProps) {
  const [editText, setEditText] = useState(draft.read);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Reopening a draft on the way back to its chapter must not raise the keyboard.
    if (!draft.read()) inputRef.current?.focus();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- on mount only
  }, []);

  const handleSave = () => {
    if (editText.trim()) {
      onSave(editText.trim());
      setEditText('');
    } else {
      onCancel();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSave();
    } else if (e.key === 'Escape') {
      setEditText('');
      onCancel();
    }
  };

  return (
    <div className="chapter-title-creator flex min-w-0 flex-1 items-center gap-1 animate-slide-up" role="dialog" aria-label="Create chapter title">
      <label htmlFor="chapter-title-input" className="sr-only">
        Chapter title
      </label>
      <input
        id="chapter-title-input"
        ref={inputRef}
        type="text"
        value={editText}
        onChange={(e) => { setEditText(e.target.value); draft.write(e.target.value); }}
        onKeyDown={handleKeyDown}
        onBlur={handleSave}
        className="min-w-0 flex-1 bg-transparent border-none outline-none py-2
                   text-scripture-accent font-scripture text-2xl font-semibold 
                   focus:outline-none placeholder:text-scripture-muted"
        placeholder="Chapter title"
        aria-label="Chapter title"
      />
      <button
        onClick={handleSave}
        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-scripture-accent hover:bg-scripture-elevated transition-colors"
        title="Save (Enter)"
        aria-label="Save chapter title"
      >
        <CheckIcon size={20} weight="bold" aria-hidden />
      </button>
      <button
        onClick={onCancel}
        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-scripture-muted hover:bg-scripture-elevated transition-colors"
        title="Cancel (Esc)"
        aria-label="Cancel creating chapter title"
      >
        <XIcon size={20} weight="bold" aria-hidden />
      </button>
    </div>
  );
}
