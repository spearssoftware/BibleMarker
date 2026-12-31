/** @vitest-environment jsdom */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExportPopover } from '../ExportPopover';
import { useAppModeStore, type AppMode } from '@/stores/appModeStore';

const { buildPassagePdf } = vi.hoisted(() => ({
  buildPassagePdf: vi.fn(async (_input: { isStudyMode: boolean }) => new Uint8Array()),
}));

vi.mock('@/lib/passage-pdf', () => ({
  buildPassagePdf,
  getTranslationAttribution: () => '',
  openSavedPdf: vi.fn(async () => {}),
  passageFilename: () => 'x.pdf',
}));
vi.mock('@/lib/pdf/save', () => ({ savePdfBytes: vi.fn(async () => ({ cancelled: true })) }));
vi.mock('@/lib/database', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/database')>()),
  getChapterAnnotations: vi.fn(async () => []),
  getChapterHeadings: vi.fn(async () => []),
  getChapterTitle: vi.fn(async () => null),
  getChapterNotes: vi.fn(async () => []),
}));

afterEach(() => {
  cleanup();
  buildPassagePdf.mockClear();
});

describe('ExportPopover', () => {
  it.each<[AppMode, boolean]>([['read', false], ['plan', false], ['study', true]])(
    'exports key words only from Study (%s)',
    async (mode, isStudyMode) => {
      useAppModeStore.setState({ mode });
      render(
        <ExportPopover
          translation={{ id: 'sword-KJV', name: 'King James Version', abbreviation: 'KJV', language: 'en', provider: 'sword' }}
          book="Luke"
          chapter={1}
          verses={[{ ref: { book: 'Luke', chapter: 1, verse: 1 }, text: 'Forasmuch' }]}
          onClose={vi.fn()}
          triggerRef={{ current: null }}
        />
      );
      await userEvent.setup().click(screen.getByRole('button', { name: 'Save as PDF' }));
      await waitFor(() => expect(buildPassagePdf).toHaveBeenCalledWith(expect.objectContaining({ isStudyMode })));
    }
  );
});
