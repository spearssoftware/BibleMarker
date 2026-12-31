/**
 * @vitest-environment jsdom
 *
 * A single translation is held to a readable line length outside Study. Side
 * by side translations and Study keep the full width.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { MultiTranslationView } from '../MultiTranslationView';
import { useMultiTranslationStore } from '@/stores/multiTranslationStore';
import { useAppModeStore } from '@/stores/appModeStore';
import { useBibleStore } from '@/stores/bibleStore';

vi.mock('@/lib/telemetry', () => ({ track: vi.fn() }));
vi.mock('@/lib/bible-api', () => ({
  getAllTranslations: vi.fn().mockResolvedValue([
    { id: 'kjv', name: 'King James', abbreviation: 'KJV', language: 'en', provider: 'sword' },
    { id: 'asv', name: 'American Standard', abbreviation: 'ASV', language: 'en', provider: 'sword' },
  ]),
  fetchChapter: vi.fn(async (_translationId: string, book: string, chapter: number) => ({
    book,
    chapter,
    verses: [{ ref: { book, chapter, verse: 1 }, text: 'Verse 1' }],
  })),
}));
vi.mock('@/lib/database', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/database')>()),
  getChapterAnnotations: vi.fn().mockResolvedValue([]),
  getChapterHeadings: vi.fn().mockResolvedValue([]),
  getChapterTitle: vi.fn().mockResolvedValue(null),
  getChapterNotes: vi.fn().mockResolvedValue([]),
}));

beforeEach(() => {
  useBibleStore.setState({ currentBook: 'John', currentChapter: 1 });
});

afterEach(cleanup);

describe('MultiTranslationView text width', () => {
  it.each([
    ['read', ['kjv'], true],
    ['plan', ['kjv'], true],
    ['study', ['kjv'], false],
    ['read', ['kjv', 'asv'], false],
  ] as const)('in %s with %j, capped is %s', async (mode, translationIds, capped) => {
    useAppModeStore.setState({ mode });
    useMultiTranslationStore.setState({
      activeView: { id: 'v', name: 'v', translationIds, createdAt: new Date(), updatedAt: new Date() } as never,
      loadActiveView: vi.fn(),
    });
    const { container } = render(<MultiTranslationView />);
    await screen.findAllByText('Verse 1');
    const content = container.querySelector('.custom-scrollbar > div.px-6.py-4') as HTMLElement;
    expect(content.classList.contains('max-w-2xl')).toBe(capped);
  });
});
