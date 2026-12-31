/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act, fireEvent, screen, waitFor } from '@testing-library/react';
import { MultiTranslationView } from '../MultiTranslationView';
import { fetchChapter } from '@/lib/bible-api';
import {
  getChapterAnnotations, getChapterHeadings, getChapterNotes, getChapterTitle, saveChapterTitle, saveNote,
} from '@/lib/database';
import { makeHighlightAnnotation } from '@/lib/__test__/factories';
import { useAppModeStore } from '@/stores/appModeStore';
import { useBibleStore } from '@/stores/bibleStore';
import { useStudyStore } from '@/stores/studyStore';
import { useMultiTranslationStore } from '@/stores/multiTranslationStore';

vi.mock('@/lib/telemetry', () => ({ track: vi.fn() }));
vi.mock('@/lib/bible-api', () => ({
  getAllTranslations: vi.fn(async () => [
    { id: 'ESV', name: 'English Standard Version', abbreviation: 'ESV', language: 'en', provider: 'esv' },
  ]),
  fetchChapter: vi.fn(),
}));
vi.mock('@/lib/database', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/database')>()),
  getChapterAnnotations: vi.fn(async () => []),
  getChapterHeadings: vi.fn(async () => []),
  getChapterTitle: vi.fn(async () => null),
  getChapterNotes: vi.fn(async () => []),
  saveNote: vi.fn(async () => 'id'),
  saveChapterTitle: vi.fn(async () => 'id'),
}));

const chapterOf = (book: string, chapter: number) => ({
  book,
  chapter,
  verses: [{ ref: { book, chapter, verse: 1 }, text: `Text of chapter ${chapter}.` }],
});
const goTo = (chapter: number) => act(async () => { useBibleStore.setState({ currentChapter: chapter }); });

beforeEach(() => {
  vi.mocked(fetchChapter).mockReset().mockImplementation(async (_id, book, chapter) => chapterOf(book, chapter));
  vi.mocked(getChapterTitle).mockReset().mockResolvedValue(undefined);
  vi.mocked(getChapterHeadings).mockReset().mockResolvedValue([]);
  vi.mocked(getChapterNotes).mockReset().mockResolvedValue([]);
  vi.mocked(getChapterAnnotations).mockReset().mockResolvedValue([]);
  vi.mocked(saveNote).mockClear();
  vi.mocked(saveChapterTitle).mockClear();
  useAppModeStore.setState({ mode: 'study' });
  useBibleStore.setState({ currentBook: 'John', currentChapter: 13, currentModuleId: 'ESV' });
  useMultiTranslationStore.setState({
    activeView: { id: 'v', name: 'v', translationIds: ['ESV'], createdAt: new Date(), updatedAt: new Date() } as never,
    loadActiveView: vi.fn(),
  });
});

// jsdom has no layout; opening the verse menu scrolls to its verse.
Element.prototype.scrollIntoView = vi.fn();

afterEach(cleanup);

describe('MultiTranslationView when the chapter changes', () => {
  it.each(['resolves', 'fails'])('ignores a slow chapter that %s after the reader has moved on', async outcome => {
    let settle = () => {};
    vi.mocked(fetchChapter).mockImplementation((_id, book, chapter) =>
      chapter === 13
        ? new Promise((resolve, reject) => {
            settle = () => (outcome === 'resolves' ? resolve(chapterOf(book, 13)) : reject(new Error('offline')));
          })
        : Promise.resolve(chapterOf(book, chapter))
    );
    render(<MultiTranslationView />);
    await waitFor(() => expect(fetchChapter).toHaveBeenCalled());
    await goTo(14);
    await screen.findByText('Text of chapter 14.');

    await act(async () => { settle(); });

    expect(screen.getByText('Text of chapter 14.')).toBeTruthy();
    expect(screen.queryByText('Text of chapter 13.')).toBeNull();
    expect(screen.queryByText(/failed to load|offline/)).toBeNull();
  });

  it('keeps an unsaved note with the chapter it was started in', async () => {
    render(<MultiTranslationView />);
    await screen.findByText('Text of chapter 13.');
    fireEvent.click(screen.getByTitle('Verse options'));
    fireEvent.click(await screen.findByText(/note/i));
    fireEvent.change(screen.getByLabelText('Note content'), { target: { value: 'About 13' } });

    await goTo(14);
    await screen.findByText('Text of chapter 14.');
    expect(screen.queryByLabelText('Note content')).toBeNull();

    await goTo(13);
    await screen.findByText('Text of chapter 13.');
    expect((screen.getByLabelText('Note content') as HTMLTextAreaElement).value).toBe('About 13');
    await act(async () => { fireEvent.click(screen.getByLabelText('Save note')); });
    expect(vi.mocked(saveNote).mock.calls[0][0]).toMatchObject({
      content: 'About 13', ref: { book: 'John', chapter: 13, verse: 1 },
    });
    expect(screen.queryByLabelText('Note content')).toBeNull();
  });

  it('keeps an unsaved chapter title with its chapter, and drops an empty one', async () => {
    render(<MultiTranslationView />);
    await screen.findByText('Text of chapter 13.');
    fireEvent.click(screen.getByText('Add title'));
    fireEvent.change(screen.getByPlaceholderText('Chapter title'), { target: { value: 'The basin' } });
    await goTo(14);
    expect(screen.queryByPlaceholderText('Chapter title')).toBeNull();
    fireEvent.click(screen.getByText('Add title'));
    await goTo(13);
    expect((screen.getByPlaceholderText('Chapter title') as HTMLInputElement).value).toBe('The basin');
    await goTo(14);
    expect(screen.queryByPlaceholderText('Chapter title')).toBeNull();
    expect(saveChapterTitle).not.toHaveBeenCalled();
  });

  it('keeps an unsaved chapter title with the study it was started in', async () => {
    const study = (id: string | null) => act(async () => { useStudyStore.setState({ activeStudyId: id }); });
    const field = () => screen.getByPlaceholderText<HTMLInputElement>('Chapter title');
    await study('a');
    render(<MultiTranslationView />);
    await screen.findByText('Text of chapter 13.');
    fireEvent.click(screen.getByText('Add title'));
    fireEvent.change(field(), { target: { value: 'For A' } });
    await study('b');
    fireEvent.click(screen.getByText('Add title'));
    fireEvent.change(field(), { target: { value: 'For B' } });
    await study('a');
    expect(field().value).toBe('For A');
    await act(async () => { fireEvent.blur(field()); });
    expect(vi.mocked(saveChapterTitle).mock.calls[0][0]).toMatchObject({ title: 'For A', studyId: 'a' });
    await study(null);
  });

  it.each([
    ['title', 'Title 13', 'Enter chapter title...'],
    ['note', 'Note 13', 'Enter your note...'],
  ])('keeps an edit to a saved %s with its chapter', async (kind, saved, placeholder) => {
    const dates = { createdAt: new Date(), updatedAt: new Date() };
    vi.mocked(getChapterTitle).mockImplementation(async (_m, book, chapter) => (
      { id: `title${chapter}`, book, chapter, title: `Title ${chapter}`, ...dates }
    ));
    vi.mocked(getChapterNotes).mockImplementation(async (moduleId, book, chapter) => [
      { id: `note${chapter}`, moduleId, ref: { book, chapter, verse: 1 }, content: `Note ${chapter}`, ...dates },
    ]);
    render(<MultiTranslationView />);
    fireEvent.click(await screen.findByText(saved));
    fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value: 'Edited 13' } });

    await goTo(14);
    expect(await screen.findByText('Title 14')).toBeTruthy();
    expect(screen.getByText('Note 14')).toBeTruthy();
    expect(screen.queryByPlaceholderText(placeholder)).toBeNull();

    await goTo(13);
    const field = await screen.findByPlaceholderText<HTMLInputElement>(placeholder);
    expect(field.value).toBe('Edited 13');
    await act(async () => { fireEvent.blur(field); });
    const save = kind === 'title' ? saveChapterTitle : saveNote;
    expect(vi.mocked(save).mock.calls.map(c => c[0].id)).toEqual([`${kind}13`]);
  });

  it('never draws the last chapter\'s title, headings or marks on this one', async () => {
    const dates = { createdAt: new Date(), updatedAt: new Date() };
    const at13 = { book: 'John', chapter: 13, verse: 1 };
    const only13 = <T,>(value: T) => async (_m: unknown, _b: string, chapter: number) =>
      (chapter === 13 ? value : new Promise<never>(() => {}));
    vi.mocked(getChapterTitle).mockImplementation(only13({ id: 't', book: 'John', chapter: 13, title: 'Title 13', ...dates }));
    vi.mocked(getChapterHeadings).mockImplementation(only13([{ id: 'h', beforeRef: at13, title: 'Heading 13', ...dates }]));
    vi.mocked(getChapterAnnotations).mockImplementation(
      only13([makeHighlightAnnotation({ moduleId: 'ESV', startRef: at13, endRef: at13, startOffset: 0, endOffset: 4 })])
    );
    const { container } = render(<MultiTranslationView />);
    await screen.findByText('Heading 13');
    await waitFor(() => expect(container.querySelector('.annotation-text')).toBeTruthy());

    await goTo(14);
    await screen.findByText('Text of chapter 14.');

    expect(screen.queryByText('Title 13')).toBeNull();
    expect(screen.queryByText('Heading 13')).toBeNull();
    expect(container.querySelector('.annotation-text')).toBeNull();
  });
});
