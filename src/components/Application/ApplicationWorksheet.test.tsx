/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ApplicationEntry } from '@/types';

const db = vi.hoisted(() => ({ entries: [] as ApplicationEntry[], fail: false }));
vi.mock('@/lib/database', () => ({
  getAllApplications: vi.fn(async () => [...db.entries]),
  saveApplication: vi.fn(async (entry: ApplicationEntry) => {
    if (db.fail) throw new Error('disk full');
    db.entries = [...db.entries.filter((e) => e.id !== entry.id), entry];
  }),
  deleteApplication: vi.fn(async () => {}),
  getChapterAnnotations: vi.fn(async () => []),
}));
const offerReviewSoon = vi.hoisted(() => vi.fn());
vi.mock('@/lib/reviewPrompt', () => ({ offerReviewSoon }));

import { ApplicationWorksheet } from './ApplicationWorksheet';
import { saveApplication } from '@/lib/database';

const renderForm = (isCreating = true) =>
  render(
    <ApplicationWorksheet
      verseRef={{ book: 'John', chapter: 3, verse: 16 }}
      isCreating={isCreating}
      setIsCreating={() => {}}
    />
  );

describe('ApplicationWorksheet review prompt', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    vi.clearAllMocks();
    db.entries = [];
    db.fail = false;
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(cleanup);

  it('offers a review after a new entry is saved', async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText('Teaching'), 'God gives.');
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(offerReviewSoon).toHaveBeenCalledOnce());
    expect(db.entries).toHaveLength(1);
  });

  it('does not offer one when the save fails', async () => {
    db.fail = true;
    renderForm();
    await userEvent.type(screen.getByLabelText('Teaching'), 'God gives.');
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(saveApplication).toHaveBeenCalled());
    expect(offerReviewSoon).not.toHaveBeenCalled();
  });

  it('does not offer one after editing an entry', async () => {
    const now = new Date();
    db.entries = [
      { id: 'a1', verseRef: { book: 'John', chapter: 3, verse: 16 }, teaching: 'God gives.', createdAt: now, updatedAt: now },
    ];
    renderForm(false);
    await userEvent.click(await screen.findByRole('button', { name: /^Actions for/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    await userEvent.type(screen.getByLabelText('Teaching'), ' Freely.');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(db.entries[0].teaching).toBe('God gives. Freely.'));
    expect(offerReviewSoon).not.toHaveBeenCalled();
  });
});
