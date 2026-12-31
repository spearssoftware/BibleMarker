/**
 * Chapter Title Editor Component
 * 
 * Displays and allows editing of user-created chapter titles.
 */

import { CheckIcon, TrashIcon } from '@phosphor-icons/react';
import { useState, useEffect } from 'react';
import type { InlineDraft } from '@/hooks/useInlineDrafts';
import type { ChapterTitle } from '@/types';

interface ChapterTitleEditorProps {
  title: ChapterTitle;
  /** Controlled editing state; provide together with onEditingChange. */
  isEditing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  /** Keeps typed text while this editor is off the page. */
  draft?: InlineDraft;
  onSave?: (title: ChapterTitle) => void;
  onDelete?: (id: string) => void;
  readOnly?: boolean;
}

export function ChapterTitleEditor({ 
  title,
  isEditing: isEditingProp,
  onEditingChange,
  draft,
  onSave, 
  onDelete,
  readOnly
}: ChapterTitleEditorProps) {
  const [localEditing, setLocalEditing] = useState(false);
  const isEditing = isEditingProp ?? localEditing;
  // Text brought back from a draft must not raise the keyboard.
  const [resumed, setResumed] = useState(() => !!draft?.read());
  const setIsEditing = (editing: boolean) => {
    if (!editing) setResumed(false);
    setLocalEditing(editing);
    onEditingChange?.(editing);
  };
  const [editText, setEditText] = useState(() => draft?.read() || title.title);
  const [isDeleting, setIsDeleting] = useState(false);

  // Sync editText when title prop changes (but not while editing)
  useEffect(() => {
    if (!isEditing) {
      queueMicrotask(() => setEditText(title.title));
    }
  }, [title.title, isEditing]);

  const handleSave = () => {
    // Don't save if we're deleting
    if (isDeleting) {
      setIsDeleting(false);
      return;
    }
    if (editText.trim() && onSave) {
      const newTitle = editText.trim();
      const updatedTitle: ChapterTitle = {
        ...title,
        title: newTitle,
        updatedAt: new Date(),
      };
      
      // If theme matches the old title, sync it to the new title
      if (title.theme === title.title) {
        updatedTitle.theme = newTitle;
      }
      
      onSave(updatedTitle);
    }
    setIsEditing(false);
  };

  const handleDelete = () => {
    if (onDelete) {
      setIsDeleting(true);
      onDelete(title.id);
      setIsEditing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSave();
    } else if (e.key === 'Escape') {
      setEditText(title.title);
      setIsEditing(false);
    }
  };

  if (isEditing && !readOnly) {
    return (
      <div className="chapter-title-editor flex min-w-0 flex-1 items-center gap-1">
        <input
          type="text"
          value={editText}
          onChange={(e) => { setEditText(e.target.value); draft?.write(e.target.value); }}
          onKeyDown={handleKeyDown}
          onBlur={handleSave}
          className="min-w-0 flex-1 bg-scripture-elevated border border-scripture-border rounded px-3 py-2
                     text-scripture-text font-ui text-base focus:outline-none focus:border-scripture-accent"
          placeholder="Enter chapter title..."
          autoFocus={!resumed}
        />
        <button
          onClick={handleSave}
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-scripture-accent hover:bg-scripture-elevated"
          aria-label="Save chapter title"
        >
          <CheckIcon size={20} weight="bold" aria-hidden />
        </button>
        {onDelete && (
          <button
            onClick={handleDelete}
            onMouseDown={(e) => {
              // Prevent input blur from firing before delete
              e.preventDefault();
            }}
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-scripture-error hover:bg-scripture-elevated"
            aria-label="Delete chapter title"
          >
            <TrashIcon size={20} aria-hidden />
          </button>
        )}
      </div>
    );
  }

  return (
    <div 
      className={`chapter-title font-scripture text-2xl font-semibold leading-snug text-scripture-accent
                 flex items-baseline gap-2 group${readOnly ? '' : ' cursor-pointer'}`}
      onClick={readOnly ? undefined : () => setIsEditing(true)}
      title={readOnly ? undefined : 'Click to edit'}
    >
      <span>{title.title}</span>
      {!readOnly && (
        <span className="font-ui text-xs text-scripture-muted opacity-0 group-hover:opacity-100 transition-opacity font-normal">
          Edit
        </span>
      )}
    </div>
  );
}
