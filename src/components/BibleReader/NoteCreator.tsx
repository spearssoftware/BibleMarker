/**
 * Note Creator Component
 * 
 * Inline form for creating a new note.
 */

import { NoteIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Button, Textarea } from '@/components/shared';
import type { InlineDraft } from '@/hooks/useInlineDrafts';

interface NoteCreatorProps {
  verseNum: number;
  draft: InlineDraft;
  range?: { startVerse: number; endVerse: number };
  onSave: (content: string) => void;
  onCancel: () => void;
}

export function NoteCreator({ 
  verseNum,
  draft,
  range,
  onSave, 
  onCancel 
}: NoteCreatorProps) {
  const [content, setContent] = useState(draft.read);
  // Reopening a draft on the way back to its chapter must not raise the keyboard.
  const [startedEmpty] = useState(content === '');

  const handleSave = () => {
    if (content.trim()) {
      onSave(content.trim());
      setContent('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      handleSave();
    } else if (e.key === 'Escape') {
      onCancel();
    }
  };

  return (
    <div className="note-creator my-3 p-3 rounded-2xl bg-scripture-elevated/60 animate-scale-in" role="dialog" aria-label={`Create note for verse ${verseNum}${range ? ` (verses ${range.startVerse}-${range.endVerse})` : ''}`}>
      <div className="flex items-start gap-2">
        <NoteIcon size={18} className="mt-1 flex-shrink-0 text-scripture-accent" aria-hidden />
        <div className="flex-1 min-w-0">
          <Textarea
            id={`note-textarea-${verseNum}`}
            value={content}
            onChange={(e) => { setContent(e.target.value); draft.write(e.target.value); }}
            onKeyDown={handleKeyDown}
            className="w-full min-h-[80px]"
            placeholder="Enter your note... (Cmd/Ctrl+Enter to save)"
            autoFocus={startedEmpty}
            aria-label="Note content"
          />
        </div>
      </div>
      {range && (
        <p className="text-scripture-muted text-xs font-ui mt-2 ml-6" role="note" aria-live="polite">
          Note will cover verses {range.startVerse}-{range.endVerse}
        </p>
      )}
      <div className="flex items-center justify-center sm:justify-end gap-2 mt-2">
        <Button variant="ghost" onClick={onCancel} aria-label="Cancel creating note">Cancel</Button>
        <Button onClick={handleSave} disabled={!content.trim()} aria-label="Save note">Save</Button>
      </div>
    </div>
  );
}
