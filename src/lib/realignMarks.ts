/**
 * Marks store character offsets into the verse text they were made on. The
 * bundled ASV used to run words together around its added words ("whoisagainst"),
 * and restoring those spaces moved later words along. Offsets are corrected as
 * they are read, never in the database: marks sync to devices that still show
 * the old text.
 */

import type { Annotation, Verse } from '@/types';

/** Where spaces were restored, by the verse's text now. Any other text never moved. */
const restoredSpaces = new Map<string, number[]>();

/** Record that `text` is `oldText` with spaces put in. Called by whatever reads the verse. */
export function noteRestoredSpaces(oldText: string, text: string): void {
  if (oldText === text || restoredSpaces.has(text)) return;
  const spaces: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== oldText[i - spaces.length]) spaces.push(i);
  }
  restoredSpaces.set(text, spaces);
}

/** Letters and digits only: a stored range may take in punctuation its text leaves out. */
const lettersOf = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Where the marked words now sit, or null when the stored range already covers
 * them, or never did.
 */
export function realignRange(
  verseText: string,
  markedText: string,
  start: number,
  end: number
): { start: number; end: number } | null {
  const spaces = restoredSpaces.get(verseText);
  if (!spaces) return null;
  const wanted = lettersOf(markedText);
  if (!wanted || end <= start || lettersOf(verseText.slice(start, end)) === wanted) return null;

  const isRestored = new Set(spaces);
  const oldText = [...verseText].filter((_, i) => !isRestored.has(i)).join('');
  if (lettersOf(oldText.slice(start, end)) !== wanted) return null;

  const moved = (offset: number) => spaces.reduce((at, space) => (space <= at ? at + 1 : at), offset);
  return { start: moved(start), end: moved(end - 1) + 1 };
}

/** `annotations` with the offsets of single-verse marks corrected for `verses`. */
export function realignAnnotations(annotations: Annotation[], verses: Verse[]): Annotation[] {
  const textByVerse = new Map(verses.map(v => [v.ref.verse, v.text]));
  return annotations.map(ann => {
    const ref = ann.type === 'symbol' ? ann.ref : ann.startRef;
    if (ann.endRef && ann.endRef.verse !== ref.verse) return ann;
    const text = textByVerse.get(ref.verse);
    if (!text || !ann.selectedText || ann.startOffset === undefined || ann.endOffset === undefined) return ann;
    const range = realignRange(text, ann.selectedText, ann.startOffset, ann.endOffset);
    if (!range) return ann;
    // Word positions take precedence when drawing, and they have moved too.
    return {
      ...ann,
      startOffset: range.start,
      endOffset: range.end,
      startWordIndex: undefined,
      endWordIndex: undefined,
    };
  });
}
