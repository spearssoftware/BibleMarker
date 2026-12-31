/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { SplitLayout } from '../SplitLayout';
import { useAppModeStore } from '@/stores/appModeStore';
import { usePanelStore } from '@/stores/panelStore';

let discoveryEnabled = true;
vi.mock('@/lib/discovery-config', () => ({
  useDiscoveryEnabled: () => discoveryEnabled,
  getDiscoveryEnabled: () => discoveryEnabled,
}));
const { trackMock } = vi.hoisted(() => ({ trackMock: vi.fn() }));
vi.mock('@/lib/telemetry', () => ({ track: trackMock }));

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function layoutPadding() {
  const { container } = render(<SplitLayout panel={null}>content</SplitLayout>);
  return (container.firstElementChild as HTMLElement).style.paddingBottom;
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver);
  discoveryEnabled = true;
  usePanelStore.setState({ orientation: 'horizontal' });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SplitLayout bottom padding', () => {
  it('reserves the toolbar height when the bottom bar is visible', () => {
    act(() => useAppModeStore.setState({ mode: 'study' }));
    expect(layoutPadding()).toBe('60px');
  });

  it('reserves only the safe-area inset in Read', () => {
    act(() => useAppModeStore.setState({ mode: 'read' }));
    expect(layoutPadding()).toBe('env(safe-area-inset-bottom, 0px)');
  });
});

describe('Discover handle', () => {
  const HEIGHT = 800;
  const handle = () => screen.queryByRole('button', { name: 'Open Discover' });
  const divider = () => screen.queryByRole('button', { name: 'Close Discover' });
  const renderLayout = () => render(<SplitLayout panel={<div>panel</div>}>content</SplitLayout>);

  function drag(from: number, to: number) {
    fireEvent.pointerDown(handle()!, { clientY: from });
    fireEvent.pointerMove(document, { clientY: to });
    fireEvent.pointerUp(document, { clientY: to });
  }

  beforeEach(() => {
    trackMock.mockClear();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 400, height: HEIGHT, top: 0, left: 0, right: 400, bottom: HEIGHT, x: 0, y: 0, toJSON: () => ({}),
    });
    useAppModeStore.setState({ mode: 'read' });
    usePanelStore.setState({
      orientation: 'vertical', activePanel: null, returnPanel: null, isCollapsed: false, isPinned: false,
      splitRatio: 0.6, isDragging: false,
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('is absent in Study', () => {
    useAppModeStore.setState({ mode: 'study' });
    renderLayout();
    expect(handle()).toBeNull();
  });

  it('is absent when the kill switch is off', () => {
    discoveryEnabled = false;
    renderLayout();
    expect(handle()).toBeNull();
  });

  it('opens the panel on a tap, tracks it, and comes back when the panel closes', () => {
    renderLayout();
    fireEvent.click(handle()!);
    expect(usePanelStore.getState().activePanel).toBe('discovery');
    expect(usePanelStore.getState().splitRatio).toBe(0.6);
    expect(trackMock).toHaveBeenCalledExactlyOnceWith('discovery_chip_tapped');
    expect(handle()).toBeNull();
    expect(divider()).not.toBeNull();

    act(() => usePanelStore.getState().closePanel());
    expect(handle()).not.toBeNull();
    expect(divider()).toBeNull();
  });

  it.each(['Enter', ' '])('opens the panel with the %j key', key => {
    renderLayout();
    fireEvent.keyDown(handle()!, { key });
    expect(usePanelStore.getState().activePanel).toBe('discovery');
  });

  it('reopens a collapsed panel', () => {
    usePanelStore.setState({ activePanel: 'discovery', isPinned: true, isCollapsed: true });
    renderLayout();
    fireEvent.click(handle()!);
    expect(usePanelStore.getState().isCollapsed).toBe(false);
  });

  it('follows an upward drag on the same element', () => {
    renderLayout();
    const element = handle();
    drag(HEIGHT, HEIGHT / 2);
    expect(usePanelStore.getState().activePanel).toBe('discovery');
    expect(usePanelStore.getState().splitRatio).toBe(0.5);
    expect(usePanelStore.getState().isDragging).toBe(false);
    expect(divider()).toBe(element);
    expect(trackMock).toHaveBeenCalledTimes(1);
  });

  it('sits at the right edge on a wide layout and follows a leftward drag', () => {
    usePanelStore.setState({ orientation: 'horizontal' });
    renderLayout();
    expect(handle()!.style.width).toBe('44px');
    fireEvent.pointerDown(handle()!, { clientX: 400 });
    fireEvent.pointerMove(document, { clientX: 240 });
    fireEvent.pointerUp(document, { clientX: 240 });
    expect(usePanelStore.getState().activePanel).toBe('discovery');
    expect(usePanelStore.getState().splitRatio).toBe(0.6);
    expect(divider()).not.toBeNull();
  });

  it.each([
    [0.6, 0.6],
    [0.95, 0.5],
  ])('settles a short pull from a saved ratio of %s at %s', (saved, settled) => {
    usePanelStore.setState({ splitRatio: saved });
    renderLayout();
    drag(HEIGHT, HEIGHT - 40);
    expect(usePanelStore.getState().activePanel).toBe('discovery');
    expect(usePanelStore.getState().splitRatio).toBe(settled);
  });

  it('closes Discover on a tap and keeps its size', () => {
    renderLayout();
    fireEvent.click(handle()!);
    fireEvent.pointerDown(divider()!, { clientY: 480 });
    fireEvent.pointerUp(document, { clientY: 480 });
    fireEvent.click(divider()!);
    expect(usePanelStore.getState().activePanel).toBeNull();
    expect(usePanelStore.getState().splitRatio).toBe(0.6);
    expect(handle()).not.toBeNull();
  });

  it('resizes on a drag without closing, though a click follows it', () => {
    renderLayout();
    fireEvent.click(handle()!);
    fireEvent.pointerDown(divider()!, { clientY: 480 });
    fireEvent.pointerMove(document, { clientY: 320 });
    fireEvent.pointerUp(document, { clientY: 320 });
    fireEvent.click(divider()!);
    expect(usePanelStore.getState().activePanel).toBe('discovery');
    expect(usePanelStore.getState().splitRatio).toBeCloseTo(0.4);
  });

  it('leaves other panels open on a tap', () => {
    usePanelStore.setState({ activePanel: 'keywords' });
    renderLayout();
    expect(divider()).toBeNull();
    fireEvent.click(screen.getByRole('separator', { name: 'Resize panels' }));
    expect(usePanelStore.getState().activePanel).toBe('keywords');
  });

  it('gives Settings the whole page when upright, and shares it sideways', () => {
    usePanelStore.setState({ activePanel: 'settings' });
    renderLayout();
    expect(screen.queryByRole('separator')).toBeNull();
    expect(screen.getByRole('main', { hidden: true }).closest('[inert]')).not.toBeNull();

    act(() => usePanelStore.setState({ orientation: 'horizontal' }));
    expect(screen.getByRole('separator', { name: 'Resize panels' })).toBeTruthy();
    expect(screen.getByRole('main').closest('[inert]')).toBeNull();
  });

  it('ignores a downward drag', () => {
    renderLayout();
    drag(HEIGHT - 40, HEIGHT);
    expect(usePanelStore.getState().activePanel).toBeNull();
    expect(usePanelStore.getState().splitRatio).toBe(0.6);
  });
});
