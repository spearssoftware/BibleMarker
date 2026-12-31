/**
 * Note Editor Component
 * 
 * Displays and allows editing of user-created notes.
 */

import { NoteIcon } from '@phosphor-icons/react';
import { useState, useEffect } from 'react';
import type { InlineDraft } from '@/hooks/useInlineDrafts';
import type { Note } from '@/types';
import { Button, Textarea } from '@/components/shared';

interface NoteEditorProps {
  note: Note;
  verseNum: number;
  book: string;
  chapter: number;
  /**
   * Controlled editing state. Provide together with onEditingChange when the
   * parent may remount this component while the editor is open (e.g. the
   * verse list re-keys on resize) — local state would be wiped by the remount.
   */
  isEditing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  /** Keeps typed text while this editor is off the page. */
  draft?: InlineDraft;
  onSave?: (note: Note) => void;
  onDelete?: (id: string) => void;
}

export function NoteEditor({
  note,
  isEditing: isEditingProp,
  onEditingChange,
  draft,
  onSave,
  onDelete
}: NoteEditorProps) {
  const [localEditing, setLocalEditing] = useState(false);
  const isEditing = isEditingProp ?? localEditing;
  // Text brought back from a draft must not raise the keyboard.
  const [resumed, setResumed] = useState(() => !!draft?.read());
  const setIsEditing = (editing: boolean) => {
    if (!editing) setResumed(false);
    setLocalEditing(editing);
    onEditingChange?.(editing);
  };
  const [editContent, setEditContent] = useState(() => draft?.read() || note.content);
  const [isDeleting, setIsDeleting] = useState(false);

  // Sync editContent when note prop changes (but not while editing)
  useEffect(() => {
    if (!isEditing) {
      queueMicrotask(() => setEditContent(note.content));
    }
  }, [note.content, isEditing]);

  const handleSave = () => {
    // Don't save if we're deleting
    if (isDeleting) {
      setIsDeleting(false);
      return;
    }
    if (editContent.trim() && onSave) {
      onSave({
        ...note,
        content: editContent.trim(),
        updatedAt: new Date(),
      });
    }
    setIsEditing(false);
  };

  const handleDelete = () => {
    if (onDelete) {
      setIsDeleting(true);
      onDelete(note.id);
      setIsEditing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      handleSave();
    } else if (e.key === 'Escape') {
      setEditContent(note.content);
      setIsEditing(false);
    }
  };

  if (isEditing) {
    return (
      <div className="note-editor my-3 p-3 rounded-2xl bg-scripture-elevated/60">
        <div className="flex items-start gap-2">
          <NoteIcon size={18} className="mt-1 flex-shrink-0 text-scripture-accent" aria-hidden />
          <div className="flex-1 min-w-0">
            <Textarea
              value={editContent}
              onChange={(e) => { setEditContent(e.target.value); draft?.write(e.target.value); }}
              onKeyDown={handleKeyDown}
              onBlur={handleSave}
              className="w-full min-h-[80px]"
              placeholder="Enter your note..."
              autoFocus={!resumed}
            />
          </div>
        </div>
        <div className="flex items-center justify-center sm:justify-end gap-2 mt-2">
          {onDelete && (
            <Button
              variant="destructive"
              onClick={handleDelete}
              onMouseDown={(e) => {
                // Prevent textarea blur from firing before delete
                e.preventDefault();
              }}
            >
              Delete
            </Button>
          )}
          <Button onClick={handleSave}>Save</Button>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="note-display my-3 p-3 rounded-2xl bg-scripture-elevated/60
                 cursor-pointer hover:bg-scripture-elevated transition-colors"
      onClick={() => setIsEditing(true)}
      title="Click to edit"
    >
      <div className="flex items-start gap-2">
        <NoteIcon size={18} className="mt-0.5 flex-shrink-0 text-scripture-accent" aria-hidden />
        <div className="flex-1">
          <p className="text-scripture-text text-sm font-ui whitespace-pre-wrap leading-relaxed">
            {note.content}
          </p>
        </div>
      </div>
    </div>
  );
}
