/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditDeleteMenu } from '../ActionMenu';

afterEach(cleanup);

function setup() {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  render(<EditDeleteMenu name="abide" onEdit={onEdit} onDelete={onDelete} />);
  return { onEdit, onDelete, trigger: screen.getByRole('button', { name: 'Actions for abide' }) };
}

describe('ActionMenu', () => {
  it('opens on a tap, runs the chosen action once and closes', async () => {
    const { onEdit, onDelete, trigger } = setup();
    expect(screen.queryByRole('menu')).toBeNull();

    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));

    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('moves with the arrow keys and gives focus back on Escape', async () => {
    const { trigger } = setup();
    await userEvent.click(trigger);
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Edit' }));

    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Delete' }));

    const pageEscape = vi.fn();
    document.addEventListener('keydown', pageEscape);
    await userEvent.keyboard('{Escape}');
    document.removeEventListener('keydown', pageEscape);

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(pageEscape).not.toHaveBeenCalled();
  });

  it('closes on a tap elsewhere', async () => {
    const { trigger } = setup();
    await userEvent.click(trigger);
    await userEvent.click(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
