import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** A new note, heading or chapter title, or an edit to the saved one with this id. */
export type DraftSlot = 'title' | `note:${number}` | `heading:${number}` | `edit:${string}`;

/** The unsaved text behind one inline creator or editor. */
export interface InlineDraft {
  read: () => string;
  write: (text: string) => void;
}

/**
 * The inline creators and editors open in the reader. Each belongs to the
 * chapter it was opened in: it leaves the page with that chapter, so it can't
 * save to another one, and is back with its text when the reader returns. One
 * with nothing typed closes. New titles and headings also belong to a study.
 */
export function useInlineDrafts(book: string, chapter: number, studyId: string | null) {
  const prefix = `${book}:${chapter}:`;
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const textsRef = useRef(new Map<string, string>());

  const closeWhere = useCallback((matches: (key: string) => boolean) => {
    setOpen(prev => {
      const next = [...prev].filter(key => !matches(key));
      return next.length === prev.size ? prev : new Set(next);
    });
  }, []);

  useEffect(() => {
    const texts = textsRef.current;
    return () => closeWhere(key => key.startsWith(prefix) && !texts.get(key)?.trim());
  }, [prefix, studyId, closeWhere]);

  return useMemo(() => {
    const keyOf = (slot: DraftSlot) =>
      prefix + (slot === 'title' || slot.startsWith('heading:') ? `${slot}:${studyId ?? ''}` : slot);
    return {
      isOpen: (slot: DraftSlot) => open.has(keyOf(slot)),
      /** Whether a new note or heading is open anywhere in this chapter. */
      anyOpen: (kind: 'note' | 'heading') =>
        [...open].some(key =>
          key.startsWith(`${prefix}${kind}:`) && (kind === 'note' || key.endsWith(`:${studyId ?? ''}`))
        ),
      start: (slot: DraftSlot) => setOpen(prev => new Set(prev).add(keyOf(slot))),
      finish: (slot: DraftSlot) => {
        textsRef.current.delete(keyOf(slot));
        closeWhere(key => key === keyOf(slot));
      },
      draftFor: (slot: DraftSlot): InlineDraft => ({
        read: () => textsRef.current.get(keyOf(slot)) ?? '',
        write: text => { textsRef.current.set(keyOf(slot), text); },
      }),
    };
  }, [open, prefix, studyId, closeWhere]);
}
