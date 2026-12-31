/**
 * Section Heading Creator Component
 * 
 * Inline form for creating a new section heading.
 */

import { CheckIcon, XIcon } from '@phosphor-icons/react';
import { useState, useRef, useEffect } from 'react';
import type { InlineDraft } from '@/hooks/useInlineDrafts';

interface SectionHeadingCreatorProps {
  verseNum: number;
  draft: InlineDraft;
  onSave: (title: string) => void;
  onCancel: () => void;
}

export function SectionHeadingCreator({ 
  verseNum,
  draft,
  onSave, 
  onCancel 
}: SectionHeadingCreatorProps) {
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
    <div className="section-heading-creator my-3 flex items-center gap-2 animate-slide-up border-b border-scripture-border/50" role="dialog" aria-label={`Create section heading before verse ${verseNum}`}>
      <label htmlFor={`section-heading-input-${verseNum}`} className="sr-only">
        Section heading text
      </label>
      <input
        id={`section-heading-input-${verseNum}`}
        ref={inputRef}
        type="text"
        value={editText}
        onChange={(e) => { setEditText(e.target.value); draft.write(e.target.value); }}
        onKeyDown={handleKeyDown}
        onBlur={handleSave}
        className="flex-1 bg-scripture-elevated border border-scripture-border/50 rounded px-3 py-1.5
                   text-scripture-text/80 font-ui text-base font-medium italic
                   focus:outline-none focus:border-scripture-accent focus:text-scripture-text"
        placeholder="Enter section heading..."
        aria-label="Section heading text"
      />
      <button
        onClick={handleSave}
        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-scripture-accent hover:bg-scripture-elevated transition-colors"
        title="Save (Enter)"
        aria-label="Save section heading"
      >
        <CheckIcon size={20} weight="bold" aria-hidden />
      </button>
      <button
        onClick={onCancel}
        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-scripture-muted hover:bg-scripture-elevated transition-colors"
        title="Cancel (Esc)"
        aria-label="Cancel creating section heading"
      >
        <XIcon size={20} weight="bold" aria-hidden />
      </button>
    </div>
  );
}
