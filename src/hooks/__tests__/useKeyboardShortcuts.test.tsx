/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, cleanup, fireEvent } from '@testing-library/react';
import { getKeyboardShortcutsHelp, useKeyboardShortcuts } from '../useKeyboardShortcuts';

const nextChapter = vi.hoisted(() => vi.fn());

vi.mock('@/stores/bibleStore', () => ({
  useBibleStore: () => ({
    nextChapter,
    previousChapter: vi.fn(),
    canGoNext: () => true,
    canGoPrevious: () => false,
  }),
}));

afterEach(cleanup);

function setup() {
  const onModeShortcut = vi.fn();
  const onToolbarTool = vi.fn();
  renderHook(() => useKeyboardShortcuts({ onModeShortcut, onToolbarTool }));
  return { onModeShortcut, onToolbarTool };
}

describe('useKeyboardShortcuts mode shortcuts', () => {
  it.each(['metaKey', 'ctrlKey'] as const)('%s+1-3 call onModeShortcut with 0-2 and leave 4 alone', (modifier) => {
    const { onModeShortcut, onToolbarTool } = setup();
    for (const key of ['1', '2', '3', '4']) {
      fireEvent.keyDown(document.body, { key, code: `Digit${key}`, [modifier]: true });
    }
    expect(onModeShortcut.mock.calls).toEqual([[0], [1], [2]]);
    expect(onToolbarTool).not.toHaveBeenCalled();
  });

  it('matches the physical digit key on layouts where it types another character', () => {
    const { onModeShortcut } = setup();
    fireEvent.keyDown(document.body, { key: '&', code: 'Digit1', metaKey: true });
    expect(onModeShortcut.mock.calls).toEqual([[0]]);
  });

  it('ignores the shortcut with Shift or Alt', () => {
    const { onModeShortcut } = setup();
    fireEvent.keyDown(document.body, { key: '1', code: 'Digit1', metaKey: true, shiftKey: true });
    fireEvent.keyDown(document.body, { key: '2', code: 'Digit2', ctrlKey: true, altKey: true });
    expect(onModeShortcut).not.toHaveBeenCalled();
  });

  it('keeps plain 1-4 routed to onToolbarTool', () => {
    const { onModeShortcut, onToolbarTool } = setup();
    for (const key of ['1', '2', '3', '4']) fireEvent.keyDown(document.body, { key });
    expect(onToolbarTool.mock.calls).toEqual([[0], [1], [2], [3]]);
    expect(onModeShortcut).not.toHaveBeenCalled();
  });

  it('works while a checkbox is focused', () => {
    const { onModeShortcut } = setup();
    const box = document.body.appendChild(document.createElement('input'));
    box.type = 'checkbox';
    fireEvent.keyDown(box, { key: '1', code: 'Digit1', metaKey: true });
    box.remove();
    expect(onModeShortcut).toHaveBeenCalledWith(0);
  });

  it('does nothing while an input is focused', () => {
    const { onModeShortcut, onToolbarTool } = setup();
    const input = document.createElement('input');
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: '1', code: 'Digit1', metaKey: true });
    fireEvent.keyDown(input, { key: '1' });
    input.remove();
    expect(onModeShortcut).not.toHaveBeenCalled();
    expect(onToolbarTool).not.toHaveBeenCalled();
  });
});

describe('useKeyboardShortcuts chapter keys', () => {
  const press = (key: string) => fireEvent.keyDown(document.body, { key });

  it.each([
    [true, 2],
    [false, 0],
  ])('with chapterKeys %s, ArrowRight and J turn %i chapters', (chapterKeys, turns) => {
    nextChapter.mockClear();
    renderHook(() => useKeyboardShortcuts({ chapterKeys }));
    press('ArrowRight');
    press('j');
    expect(nextChapter).toHaveBeenCalledTimes(turns);
  });

  it('keeps the tool keys with chapterKeys off', () => {
    const onToolbarTool = vi.fn();
    renderHook(() => useKeyboardShortcuts({ chapterKeys: false, onToolbarTool }));
    press('2');
    expect(onToolbarTool).toHaveBeenCalledWith(1);
  });
});

describe('getKeyboardShortcutsHelp', () => {
  const toolKeys = ['1', '2', '3', '4'];
  const toolRows = (isStudy: boolean) =>
    getKeyboardShortcutsHelp(isStudy).filter(row => row.keys.length === 1 && toolKeys.includes(row.keys[0]));

  it('lists the 1-4 tool rows in Study, with key 4 labelled Study Tools', () => {
    expect(toolRows(true).map(row => row.description)).toEqual([
      'Mark (Key Words)',
      'Observe',
      'Analyze',
      'Study Tools',
    ]);
  });

  it('omits the 1-4 tool rows outside Study but keeps the mode shortcuts', () => {
    expect(toolRows(false)).toEqual([]);
    const descriptions = getKeyboardShortcutsHelp(false).map(row => row.description);
    expect(descriptions).toEqual(expect.arrayContaining(['Read mode', 'Plan mode', 'Study mode']));
  });
});
