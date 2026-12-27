/** @vitest-environment jsdom */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useEffect } from 'react';
import { renderHook, cleanup, act } from '@testing-library/react';
import { useDiscoverDefaultPanel } from '../useDiscoverDefaultPanel';
import { useAppModeStore } from '@/stores/appModeStore';
import { useDiscoveryPrefsStore } from '@/stores/discoveryPrefsStore';
import { usePanelStore } from '@/stores/panelStore';

let discoveryEnabled = true;
vi.mock('@/lib/discovery-config', () => ({
  useDiscoveryEnabled: () => discoveryEnabled,
}));

const active = () => usePanelStore.getState().activePanel;

function useCorrectOrientationFirst() {
  useEffect(() => {
    usePanelStore.getState().setOrientation('vertical');
  }, []);
}

describe('useDiscoverDefaultPanel', () => {
  beforeEach(() => {
    discoveryEnabled = true;
    useAppModeStore.setState({ mode: 'read' });
    useDiscoveryPrefsStore.setState({ discoverPanelOpen: true });
    usePanelStore.setState({
      activePanel: null,
      returnPanel: null,
      isCollapsed: false,
      isPinned: false,
      orientation: 'horizontal',
    });
  });

  afterEach(cleanup);

  it('reopens the Discover panel in Read on a wide layout', () => {
    renderHook(() => useDiscoverDefaultPanel());

    expect(active()).toBe('discovery');
  });

  it('stays closed on a narrow layout', () => {
    usePanelStore.setState({ orientation: 'vertical' });
    renderHook(() => useDiscoverDefaultPanel());

    expect(active()).toBeNull();
  });

  it('stays closed when the reader last left it closed', () => {
    useDiscoveryPrefsStore.setState({ discoverPanelOpen: false });
    renderHook(() => useDiscoverDefaultPanel());

    expect(active()).toBeNull();
  });

  it('stays closed in Study', () => {
    useAppModeStore.setState({ mode: 'study' });
    renderHook(() => useDiscoverDefaultPanel());

    expect(active()).toBeNull();
  });

  it('stays closed when the kill switch is off', () => {
    discoveryEnabled = false;
    renderHook(() => useDiscoverDefaultPanel());

    expect(active()).toBeNull();
  });

  it('leaves another open panel alone', () => {
    usePanelStore.setState({ activePanel: 'settings' });
    renderHook(() => useDiscoverDefaultPanel());

    expect(active()).toBe('settings');
  });

  it('opens when the layout rotates to wide', () => {
    usePanelStore.setState({ orientation: 'vertical' });
    renderHook(() => useDiscoverDefaultPanel());
    expect(active()).toBeNull();

    act(() => usePanelStore.setState({ orientation: 'horizontal' }));

    expect(active()).toBe('discovery');
  });

  it('opens when the mode changes to Read', () => {
    useAppModeStore.setState({ mode: 'study' });
    renderHook(() => useDiscoverDefaultPanel());
    expect(active()).toBeNull();

    act(() => useAppModeStore.setState({ mode: 'read' }));

    expect(active()).toBe('discovery');
  });

  it('does not reopen after the reader closes the panel', () => {
    renderHook(() => useDiscoverDefaultPanel());
    expect(active()).toBe('discovery');

    act(() => {
      useDiscoveryPrefsStore.setState({ discoverPanelOpen: false });
      usePanelStore.getState().closePanel();
    });

    expect(active()).toBeNull();
  });

  it('decides from the store orientation at effect time, not the render-time value', () => {
    const { rerender } = renderHook(() => {
      // Runs before the hook's own effect, as useLayoutOrientation does in App.
      useCorrectOrientationFirst();
      useDiscoverDefaultPanel();
    });

    expect(usePanelStore.getState().orientation).toBe('vertical');
    expect(active()).toBeNull();
    rerender();
    expect(active()).toBeNull();
  });
});
