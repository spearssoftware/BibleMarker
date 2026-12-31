/**
 * @vitest-environment jsdom
 *
 * Loading verse texts sets state. If that state change re-runs the load, the
 * panel re-renders and re-fetches for as long as it is open.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { fetchChapter } from '@/lib/bible-api';
import { useBibleStore } from '@/stores/bibleStore';
import { useListStore } from '@/stores/listStore';
import { useMultiTranslationStore } from '@/stores/multiTranslationStore';
import type { ObservationList } from '@/types';
import { ObservationToolsPanel } from '../ObservationToolsPanel';

vi.mock('@/lib/telemetry', () => ({ track: vi.fn() }));
vi.mock('@/lib/bible-api', () => ({
  fetchChapter: vi.fn(async (_translationId: string, book: string, chapter: number) => ({
    book,
    chapter,
    verses: [{ ref: { book, chapter, verse: 1 }, text: 'In the beginning was the Word' }],
  })),
}));

const NOW = new Date(0);
const list = (id: string, chapter: number): ObservationList => ({
  id,
  title: `List ${id}`,
  keyWordId: `${id}-keyword`,
  scope: { book: 'John' },
  items: [
    { id: `${id}-item`, content: 'Word', verseRef: { book: 'John', chapter, verse: 1 }, createdAt: NOW, updatedAt: NOW },
  ],
  createdAt: NOW,
  updatedAt: NOW,
});

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });

beforeEach(() => {
  vi.mocked(fetchChapter).mockClear();
  useBibleStore.setState({ currentBook: 'John', currentChapter: 1 });
  useMultiTranslationStore.setState({
    activeView: { id: 'v', name: 'v', translationIds: ['kjv'], createdAt: NOW, updatedAt: NOW } as never,
  });
  useListStore.setState({ lists: [list('a', 1)], loadLists: vi.fn() });
});

afterEach(cleanup);

describe('ObservationToolsPanel verse texts', () => {
  it('loads each chapter once while the panel stays open', async () => {
    render(<ObservationToolsPanel onClose={vi.fn()} />);
    await settle();
    expect(fetchChapter).toHaveBeenCalledTimes(1);
  });

  it('loads again when a list is added', async () => {
    render(<ObservationToolsPanel onClose={vi.fn()} />);
    await settle();
    vi.mocked(fetchChapter).mockClear();
    act(() => useListStore.setState({ lists: [list('a', 1), list('b', 2)] }));
    await settle();
    expect(vi.mocked(fetchChapter).mock.calls.map(([, , chapter]) => chapter)).toContain(2);
  });
});
