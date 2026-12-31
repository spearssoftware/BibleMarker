import { describe, it, expect } from 'vitest';
import {
  filterPresetsByStudy,
  filterAnnotationsByStudy,
  filterPresetsForMode,
  filterAnnotationsForMode,
  isReadingMark,
} from './studyFilter';
import { makeHighlightAnnotation } from './__test__/factories';
import type { MarkingPreset } from '@/types';
import type { Annotation, TextAnnotation } from '@/types';

function createPreset(overrides: Partial<MarkingPreset> & { id: string }): MarkingPreset {
  const { id, ...rest } = overrides;
  return {
    id,
    variants: [],
    autoSuggest: true,
    usageCount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    symbol: 'cross',
    ...rest,
  };
}

function createAnnotation(overrides: Partial<TextAnnotation> & { id: string }): TextAnnotation {
  const { id, ...rest } = overrides;
  return {
    id,
    type: 'highlight',
    moduleId: 'test',
    startRef: { book: 'Gen', chapter: 1, verse: 1 },
    endRef: { book: 'Gen', chapter: 1, verse: 1 },
    color: 'yellow',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...rest,
  };
}

describe('filterPresetsByStudy', () => {
  it('returns global presets only when activeStudyId is null', () => {
    const presets: MarkingPreset[] = [
      createPreset({ id: '1', studyId: undefined }),
      createPreset({ id: '2', studyId: undefined }),
      createPreset({ id: '3', studyId: 'study-a' }),
    ];
    const result = filterPresetsByStudy(presets, null);
    expect(result.map((p) => p.id)).toEqual(['1', '2']);
  });

  it('returns global + study presets when activeStudyId is set', () => {
    const presets: MarkingPreset[] = [
      createPreset({ id: '1', studyId: undefined }),
      createPreset({ id: '2', studyId: 'study-a' }),
      createPreset({ id: '3', studyId: 'study-b' }),
    ];
    const result = filterPresetsByStudy(presets, 'study-a');
    expect(result.map((p) => p.id)).toEqual(['1', '2']);
  });
});

describe('marks whose study has been deleted', () => {
  const mark = makeHighlightAnnotation({ studyId: 'gone' });
  const visible = (activeStudyId: string | null, studyIds?: Set<string>) =>
    filterAnnotationsByStudy([mark], new Map(), activeStudyId, studyIds).length === 1;

  it('belong to no study', () => {
    expect(visible(null, new Set(['other']))).toBe(true);
    expect(visible('other', new Set(['other']))).toBe(false);
  });

  it('stay with their study while it exists, or until the studies have loaded', () => {
    expect(visible(null, new Set(['gone']))).toBe(false);
    expect(visible('gone', new Set(['gone']))).toBe(true);
    expect(visible(null)).toBe(false);
  });
});

describe('filterAnnotationsByStudy', () => {
  const globalPreset = createPreset({ id: 'global', studyId: undefined });
  const studyPreset = createPreset({ id: 'study-a', studyId: 'study-a' });
  const presetMap = new Map([
    ['global', globalPreset],
    ['study-a', studyPreset],
  ]);

  it('returns default-bucket only when activeStudyId is null', () => {
    const annotations: Annotation[] = [
      createAnnotation({ id: '1' }), // no preset = default
      createAnnotation({ id: '2', presetId: 'global' }), // global = default
      createAnnotation({ id: '3', presetId: 'study-a' }), // study = hide
    ];
    const result = filterAnnotationsByStudy(annotations, presetMap, null);
    expect(result.map((a) => a.id)).toEqual(['1', '2']);
  });

  it('returns global + study when activeStudyId is set', () => {
    const annotations: Annotation[] = [
      createAnnotation({ id: '1' }), // no preset = manual = hide
      createAnnotation({ id: '2', presetId: 'global' }),
      createAnnotation({ id: '3', presetId: 'study-a' }),
    ];
    const result = filterAnnotationsByStudy(annotations, presetMap, 'study-a');
    expect(result.map((a) => a.id)).toEqual(['2', '3']);
  });

  it('treats unknown presetId as default bucket', () => {
    const annotations: Annotation[] = [
      createAnnotation({ id: '1', presetId: 'unknown' }), // not in map
    ];
    const resultNull = filterAnnotationsByStudy(annotations, presetMap, null);
    const resultStudy = filterAnnotationsByStudy(annotations, presetMap, 'study-a');
    expect(resultNull.map((a) => a.id)).toEqual(['1']);
    expect(resultStudy.map((a) => a.id)).toEqual([]);
  });

  it('shows a preset-less annotation with a matching studyId when that study is active', () => {
    const annotations: Annotation[] = [
      createAnnotation({ id: '1', studyId: 'study-a' }), // quick highlight made in study-a
    ];
    const result = filterAnnotationsByStudy(annotations, presetMap, 'study-a');
    expect(result.map((a) => a.id)).toEqual(['1']);
  });

  it('hides a preset-less annotation whose studyId does not match the active study', () => {
    const annotations: Annotation[] = [
      createAnnotation({ id: '1', studyId: 'study-a' }), // quick highlight made in study-a
    ];
    const resultOtherStudy = filterAnnotationsByStudy(annotations, presetMap, 'study-b');
    const resultNoStudy = filterAnnotationsByStudy(annotations, presetMap, null);
    expect(resultOtherStudy.map((a) => a.id)).toEqual([]);
    expect(resultNoStudy.map((a) => a.id)).toEqual([]);
  });

  it('falls back to the legacy default-bucket rule for preset-less annotations with no studyId', () => {
    const annotations: Annotation[] = [
      createAnnotation({ id: '1' }), // legacy quick highlight, predates studyId
    ];
    const resultNull = filterAnnotationsByStudy(annotations, presetMap, null);
    const resultStudy = filterAnnotationsByStudy(annotations, presetMap, 'study-a');
    expect(resultNull.map((a) => a.id)).toEqual(['1']);
    expect(resultStudy.map((a) => a.id)).toEqual([]);
  });
});

describe('outside Study', () => {
  const readingMark = createPreset({
    id: 'reading',
    word: 'light',
    symbol: undefined,
    category: 'custom',
    highlight: { style: 'highlight', color: 'yellow' },
    scopes: [{ book: 'Gen', chapter: 1 }],
  });
  const globalKeyWord = createPreset({ id: 'global', word: 'God', symbol: 'triangle', category: 'identity' });

  it('counts only a plain mark pinned to one chapter as a reading mark', () => {
    expect(isReadingMark(readingMark)).toBe(true);
    expect(isReadingMark(globalKeyWord)).toBe(false);
    expect(isReadingMark({ ...readingMark, symbol: 'cross' })).toBe(false);
    expect(isReadingMark({ ...readingMark, category: 'themes' })).toBe(false);
    expect(isReadingMark({ ...readingMark, studyId: 'study-a' })).toBe(false);
    expect(isReadingMark({ ...readingMark, scopes: undefined })).toBe(false);
    expect(isReadingMark({ ...readingMark, scopes: [{ book: 'Gen' }] })).toBe(false);
    expect(isReadingMark({ ...readingMark, scopes: [{ book: 'Gen', chapter: 1 }, { book: 'Gen', chapter: 2 }] })).toBe(false);
  });

  it('hides key words from the text and keeps them in Study', () => {
    const presets = [readingMark, globalKeyWord];
    expect(filterPresetsForMode(presets, null, false).map(p => p.id)).toEqual(['reading']);
    expect(filterPresetsForMode(presets, null, true).map(p => p.id)).toEqual(['reading', 'global']);
  });

  it('hides symbols and applied key words, including deleted ones, and keeps plain highlights', () => {
    const symbol: Annotation = {
      id: 'symbol',
      type: 'symbol',
      moduleId: 'test',
      ref: { book: 'Gen', chapter: 1, verse: 1 },
      position: 'before',
      symbol: 'triangle',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const annotations: Annotation[] = [
      createAnnotation({ id: 'plain' }),
      createAnnotation({ id: 'in-study', studyId: 'study-a' }),
      createAnnotation({ id: 'applied', presetId: 'global' }),
      createAnnotation({ id: 'reading', presetId: 'reading' }),
      createAnnotation({ id: 'orphan', presetId: 'deleted' }),
      symbol,
    ];
    const presetMap = new Map([readingMark, globalKeyWord].map(p => [p.id, p]));
    expect(filterAnnotationsForMode(annotations, presetMap, null, false).map(a => a.id)).toEqual(['plain', 'reading']);
    expect(filterAnnotationsForMode(annotations, presetMap, null, true).map(a => a.id))
      .toEqual(['plain', 'applied', 'reading', 'orphan', 'symbol']);
  });
});
