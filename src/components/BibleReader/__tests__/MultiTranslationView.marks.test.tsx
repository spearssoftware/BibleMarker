/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act, waitFor } from '@testing-library/react';
import { createMarkingPreset, type Annotation, type Verse } from '@/types';
import { makeHighlightAnnotation } from '@/lib/__test__/factories';
import { MultiTranslationView } from '../MultiTranslationView';
import { useAppModeStore } from '@/stores/appModeStore';
import { useBibleStore } from '@/stores/bibleStore';
import { useMarkingPresetStore } from '@/stores/markingPresetStore';
import { useMultiTranslationStore } from '@/stores/multiTranslationStore';

const { data } = vi.hoisted(() => ({ data: { annotations: [] as unknown[], verses: [] as unknown[] } }));

vi.mock('@/lib/telemetry', () => ({ track: vi.fn() }));
vi.mock('@/lib/bible-api', () => ({
  getAllTranslations: vi.fn(async () => [
    { id: 'sword-KJV', name: 'King James Version', abbreviation: 'KJV', language: 'en', provider: 'sword' },
  ]),
  fetchChapter: vi.fn(async () => ({ book: 'Luke', chapter: 1, verses: data.verses })),
}));
vi.mock('@/lib/database', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/database')>()),
  getChapterAnnotations: vi.fn(async () => data.annotations),
  getChapterHeadings: vi.fn(async () => []),
  getChapterTitle: vi.fn(async () => null),
  getChapterNotes: vi.fn(async () => []),
}));

beforeEach(() => {
  const ref = { book: 'Luke', chapter: 1, verse: 6 };
  const verse: Verse = { ref, text: 'They were upright in the eyes of God.' };
  // No word, so its only marks are the saved annotations applied from it.
  const preset = createMarkingPreset({ symbol: 'triangle', highlight: { style: 'highlight', color: 'purple' } });
  const at = { moduleId: 'sword-KJV', startRef: ref, endRef: ref };
  const annotations: Annotation[] = [
    makeHighlightAnnotation({ ...at, id: 'plain', startOffset: 10, endOffset: 17 }),
    makeHighlightAnnotation({ ...at, id: 'applied', startOffset: 33, endOffset: 36, presetId: preset.id }),
    {
      id: 'symbol', type: 'symbol', moduleId: 'sword-KJV', ref, position: 'before', symbol: 'triangle',
      startOffset: 33, endOffset: 36, presetId: preset.id, createdAt: new Date(0), updatedAt: new Date(0),
    },
  ];
  data.verses = [verse];
  data.annotations = annotations;
  useMarkingPresetStore.setState({ presets: [preset] });
  useBibleStore.setState({ currentBook: 'Luke', currentChapter: 1 });
  useMultiTranslationStore.setState({
    activeView: { id: 'v', name: 'v', translationIds: ['sword-KJV'], createdAt: new Date(), updatedAt: new Date() } as never,
    loadActiveView: vi.fn(),
  });
});

afterEach(cleanup);

describe('MultiTranslationView saved marks by mode', () => {
  it('draws applied key words and symbols only in Study, and plain highlights in every mode', async () => {
    useAppModeStore.setState({ mode: 'study' });
    const { container } = render(<MultiTranslationView />);
    const marked = () => [...container.querySelectorAll('.annotation-text')].map(el => el.textContent);
    const symbols = () => container.querySelectorAll('.verse-content svg').length;

    await waitFor(() => expect(marked()).toEqual(['upright', 'God']));
    expect(symbols()).toBe(1);

    act(() => useAppModeStore.setState({ mode: 'read' }));
    await waitFor(() => expect(marked()).toEqual(['upright']));
    expect(symbols()).toBe(0);
  });
});
