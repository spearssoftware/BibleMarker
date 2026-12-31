/**
 * Section Heading Editor
 * 
 * Displays and allows editing of user-created section headings.
 */

import { CheckIcon, TrashIcon } from '@phosphor-icons/react';
import { useState, useEffect } from 'react';
import type { InlineDraft } from '@/hooks/useInlineDrafts';
import type { SectionHeading } from '@/types';

interface SectionHeadingEditorProps {
  heading: SectionHeading;
  verseNum: number;
  /**
   * Controlled editing state. Provide together with onEditingChange when the
   * parent may remount this component while the editor is open (e.g. the
   * verse list re-keys on resize) — local state would be wiped by the remount.
   */
  isEditing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  /** Keeps typed text while this editor is off the page. */
  draft?: InlineDraft;
  onSave?: (heading: SectionHeading) => void;
  onDelete?: (id: string) => void;
  readOnly?: boolean;
}

export function SectionHeadingEditor({
  heading,
  isEditing: isEditingProp,
  onEditingChange,
  draft,
  onSave,
  onDelete,
  readOnly
}: SectionHeadingEditorProps) {
  const [localEditing, setLocalEditing] = useState(false);
  const isEditing = isEditingProp ?? localEditing;
  // Text brought back from a draft must not raise the keyboard.
  const [resumed, setResumed] = useState(() => !!draft?.read());
  const setIsEditing = (editing: boolean) => {
    if (!editing) setResumed(false);
    setLocalEditing(editing);
    onEditingChange?.(editing);
  };
  const [editText, setEditText] = useState(() => draft?.read() || heading.title);
  const [isDeleting, setIsDeleting] = useState(false);

  // Sync editText when heading prop changes (but not while editing)
  useEffect(() => {
    if (!isEditing) {
      queueMicrotask(() => setEditText(heading.title));
    }
  }, [heading.title, isEditing]);

  const handleSave = () => {
    // Don't save if we're deleting
    if (isDeleting) {
      setIsDeleting(false);
      return;
    }
    if (editText.trim() && onSave) {
      onSave({
        ...heading,
        title: editText.trim(),
        updatedAt: new Date(),
      });
    }
    setIsEditing(false);
  };

  const handleDelete = () => {
    if (onDelete) {
      setIsDeleting(true);
      onDelete(heading.id);
      setIsEditing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSave();
    } else if (e.key === 'Escape') {
      setEditText(heading.title);
      setIsEditing(false);
    }
  };

  if (isEditing && !readOnly) {
    return (
      <div className="section-heading my-4 flex items-center gap-2">
        <input
          type="text"
          value={editText}
          onChange={(e) => { setEditText(e.target.value); draft?.write(e.target.value); }}
          onKeyDown={handleKeyDown}
          onBlur={handleSave}
          className="flex-1 bg-scripture-elevated border border-scripture-border rounded px-3 py-2
                     text-scripture-text font-ui text-sm focus:outline-none focus:border-scripture-accent"
          placeholder="Enter section heading..."
          autoFocus={!resumed}
        />
        <button
          onClick={handleSave}
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-scripture-accent hover:bg-scripture-elevated"
          aria-label="Save section heading"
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
            aria-label="Delete section heading"
          >
            <TrashIcon size={20} aria-hidden />
          </button>
        )}
      </div>
    );
  }

  return (
    <h3 
      className={`section-heading my-3 py-1.5 text-scripture-text/80 font-ui text-base font-medium
                 border-b border-scripture-border/50 transition-all duration-200 italic${
                   readOnly ? '' : ' cursor-pointer hover:text-scripture-text hover:border-scripture-accent/50'
                 }`}
      onClick={readOnly ? undefined : () => setIsEditing(true)}
      title={readOnly ? undefined : 'Click to edit'}
    >
      {heading.title}
    </h3>
  );
}
