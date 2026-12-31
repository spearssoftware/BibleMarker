/** @vitest-environment jsdom */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VerseNumberMenu } from '../VerseNumberMenu';

afterEach(cleanup);

describe('VerseNumberMenu', () => {
  it('shows only Note and Cancel when only onAddNote is passed', () => {
    render(<VerseNumberMenu verseNum={3} onAddNote={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getAllByRole('menuitem').map(el => el.getAttribute('aria-label') ?? el.textContent)).toEqual([
      'Note on verse 3',
      'Cancel',
    ]);
  });

  it('shows the Discover set', () => {
    render(
      <VerseNumberMenu
        verseNum={3}
        onAddNote={vi.fn()}
        onCrossRefs={vi.fn()}
        onOriginalLanguage={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('Note')).toBeTruthy();
    expect(screen.getByText('Cross-references')).toBeTruthy();
    expect(screen.getByText('Hebrew/Greek')).toBeTruthy();
    expect(screen.queryByText('Heading')).toBeNull();
    expect(screen.queryByText('Observation')).toBeNull();
    expect(screen.queryByText('Time')).toBeNull();
    expect(screen.getAllByRole('menuitem')).toHaveLength(4);
  });

  it('shows every item when every handler is passed', () => {
    render(
      <VerseNumberMenu
        verseNum={3}
        onAddHeading={vi.fn()}
        onAddNote={vi.fn()}
        onAddObservation={vi.fn()}
        onAddTimeExpression={vi.fn()}
        onCrossRefs={vi.fn()}
        onOriginalLanguage={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getAllByRole('menuitem')).toHaveLength(7);
  });

  it.each([
    ['Heading', 'onAddHeading'],
    ['Note', 'onAddNote'],
    ['Observation', 'onAddObservation'],
    ['Time', 'onAddTimeExpression'],
    ['Cross-references', 'onCrossRefs'],
    ['Hebrew/Greek', 'onOriginalLanguage'],
  ])('%s calls its handler and onClose', async (label, handlerName) => {
    const handler = vi.fn();
    const onClose = vi.fn();
    render(
      <VerseNumberMenu
        verseNum={3}
        onAddHeading={handlerName === 'onAddHeading' ? handler : vi.fn()}
        onAddNote={handlerName === 'onAddNote' ? handler : vi.fn()}
        onAddObservation={handlerName === 'onAddObservation' ? handler : vi.fn()}
        onAddTimeExpression={handlerName === 'onAddTimeExpression' ? handler : vi.fn()}
        onCrossRefs={handlerName === 'onCrossRefs' ? handler : vi.fn()}
        onOriginalLanguage={handlerName === 'onOriginalLanguage' ? handler : vi.fn()}
        onClose={onClose}
      />
    );

    await userEvent.click(screen.getByText(label));

    expect(handler).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
