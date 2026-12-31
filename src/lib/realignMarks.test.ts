import { describe, it, expect } from 'vitest';
import { noteRestoredSpaces, realignRange, realignAnnotations } from './realignMarks';
import { findKeywordMatches } from './keywordMatching';
import { makeHighlightAnnotation } from './__test__/factories';
import { createMarkingPreset, type KeywordExclusion } from '@/types';

const OLD = 'If Godisfor us, whoisagainst us?';
const NEW = 'If God is for us, who is against us?';
noteRestoredSpaces(OLD, NEW);
const ref = { book: 'Rom', chapter: 8, verse: 31 };

function moved(word: string): string | null {
  const start = OLD.lastIndexOf(word);
  const range = realignRange(NEW, word, start, start + word.length);
  return range && NEW.slice(range.start, range.end);
}

describe('realignRange', () => {
  it('follows a word that moved along', () => {
    const start = OLD.lastIndexOf('us');
    expect(realignRange(NEW, 'us', start, start + 2)).toEqual({
      start: NEW.lastIndexOf('us'),
      end: NEW.lastIndexOf('us') + 2,
    });
  });

  it('covers every word of a mark made on joined words', () => {
    expect(moved('Godisfor')).toBe('God is for');
    expect(moved('whoisagainst us')).toBe('who is against us');
  });

  it('leaves a range that already covers its words, punctuation aside', () => {
    expect(realignRange(NEW, 'against us', NEW.indexOf('against'), NEW.length)).toBeNull();
  });

  it('leaves a mark whose words were never at that place', () => {
    expect(realignRange(NEW, 'Moses', 3, 8)).toBeNull();
    expect(realignRange(NEW, 'against', 0, 7)).toBeNull();
  });

  it('leaves text that never gained a space', () => {
    // Same word a letter further on, as another translation's opening quote would put it.
    expect(realignRange('“For God so loved', 'God', 4, 7)).toBeNull();
  });
});

describe('realignAnnotations', () => {
  it('corrects the copy it returns, not the saved mark', () => {
    const start = OLD.lastIndexOf('us');
    const mark = makeHighlightAnnotation({
      startRef: ref, endRef: ref, selectedText: 'us', startOffset: start, endOffset: start + 2,
      startWordIndex: 4, endWordIndex: 4,
    });

    const [result] = realignAnnotations([mark], [{ ref, text: NEW }]);

    expect(NEW.slice(result.startOffset, result.endOffset)).toBe('us');
    expect(result.startWordIndex).toBeUndefined();
    expect(mark.startOffset).toBe(start);
  });

  it('returns marks that need nothing, or have no text loaded, as they are', () => {
    const mark = makeHighlightAnnotation({ startRef: ref, endRef: ref, selectedText: 'God', startOffset: 3, endOffset: 6 });
    expect(realignAnnotations([mark], [{ ref, text: NEW }])[0]).toBe(mark);
    expect(realignAnnotations([mark], [])[0]).toBe(mark);
  });
});

describe('dismissed key word marks', () => {
  it('stay dismissed after the word moves along', () => {
    const preset = createMarkingPreset({ word: 'us', highlight: { style: 'highlight', color: 'red' } });
    const exclusion: KeywordExclusion = {
      id: 'x', presetId: preset.id, ...ref, matchedText: 'us', startOffset: OLD.lastIndexOf('us'),
      createdAt: new Date(), updatedAt: new Date(),
    };
    const found = findKeywordMatches(NEW, ref, [preset], 'sword-ASV', [exclusion]);
    expect(found.map(m => m.startOffset)).toEqual([NEW.indexOf('us')]);
  });

  it('do not hide the word in a translation where it sits elsewhere', () => {
    const preset = createMarkingPreset({ word: 'God', highlight: { style: 'highlight', color: 'red' } });
    const exclusion: KeywordExclusion = {
      id: 'x', presetId: preset.id, ...ref, matchedText: 'god', startOffset: 4,
      createdAt: new Date(), updatedAt: new Date(),
    };
    expect(findKeywordMatches('“For God so loved', ref, [preset], 'ESV', [exclusion])).toHaveLength(1);
  });
});
