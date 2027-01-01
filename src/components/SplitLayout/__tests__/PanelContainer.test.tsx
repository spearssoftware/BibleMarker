/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { PanelContainer } from '../PanelContainer';
import { switchMode } from '@/lib/appMode';
import { useAppModeStore, type AppMode } from '@/stores/appModeStore';
import { useBibleStore } from '@/stores/bibleStore';
import { useDiscoveryPrefsStore } from '@/stores/discoveryPrefsStore';
import { usePanelStore, type PanelType } from '@/stores/panelStore';

vi.mock('@/lib/discovery-config', () => ({
  useDiscoveryEnabled: () => true,
  getDiscoveryEnabled: () => true,
}));
vi.mock('@/lib/telemetry', () => ({ track: vi.fn() }));
vi.mock('@/components/KeyWords', () => ({
  KeyWordManager: ({ onPresetCreated }: { onPresetCreated?: () => void }) => (
    <button onClick={onPresetCreated}>preset-created</button>
  ),
}));
const observeProps = vi.hoisted(() => vi.fn());
vi.mock('@/components/Observation', () => ({
  ObservationToolsPanel: (props: unknown) => {
    observeProps(props);
    return <div>observe</div>;
  },
}));
vi.mock('@/components/Analyze', () => ({ AnalyzeToolsPanel: () => <div>analyze</div> }));
vi.mock('@/components/Reference', () => ({ ReferenceToolsPanel: () => <div>reference</div> }));
vi.mock('@/components/Settings', () => ({ SettingsPanel: () => <div>settings</div> }));
vi.mock('@/components/Discovery', () => ({ DiscoveryPanel: () => <div>discovery</div> }));

const active = () => usePanelStore.getState().activePanel;
const flag = () => useDiscoveryPrefsStore.getState().discoverPanelOpen;

function setup(mode: AppMode, orientation: 'horizontal' | 'vertical', activePanel: PanelType | null = null) {
  useAppModeStore.setState({ mode });
  usePanelStore.setState({ activePanel, returnPanel: null, orientation });
}

function closePanel() {
  fireEvent.click(screen.getByLabelText('Close panel'));
}

describe('PanelContainer closing', () => {
  beforeEach(() => {
    useDiscoveryPrefsStore.setState({ discoverPanelOpen: false });
    usePanelStore.setState({ activePanel: null, returnPanel: null, isCollapsed: false, isPinned: false });
    useBibleStore.setState({ locationHistory: [] });
  });

  afterEach(cleanup);

  it('clears the flag when Discover closes in Read on a wide layout', () => {
    setup('read', 'horizontal', 'discovery');
    useDiscoveryPrefsStore.setState({ discoverPanelOpen: true });
    render(<PanelContainer />);

    closePanel();

    expect(active()).toBeNull();
    expect(flag()).toBe(false);
  });

  it('does not clear the flag when Discover closes on a narrow layout', () => {
    setup('read', 'vertical', 'discovery');
    useDiscoveryPrefsStore.setState({ discoverPanelOpen: true });
    render(<PanelContainer />);

    closePanel();

    expect(active()).toBeNull();
    expect(flag()).toBe(true);
  });

  it('does not clear the flag when Discover closes in Study', () => {
    setup('study', 'horizontal', 'discovery');
    useDiscoveryPrefsStore.setState({ discoverPanelOpen: true });
    render(<PanelContainer />);

    closePanel();

    expect(active()).toBeNull();
    expect(flag()).toBe(true);
  });

  it.each(['settings', 'reference', 'keywords'] as const)(
    'returns to Discover when %s, opened over it, closes in Read',
    panel => {
      setup('read', 'vertical', 'discovery');
      usePanelStore.getState().openPanel(panel);
      render(<PanelContainer />);

      closePanel();

      expect(active()).toBe('discovery');
      expect(flag()).toBe(false);
    }
  );

  it('still jumps back through locationHistory when Study Tools closes over Discover', () => {
    setup('read', 'vertical', 'discovery');
    usePanelStore.getState().openPanel('reference');
    useBibleStore.setState({
      currentBook: 'Gen',
      currentChapter: 5,
      locationHistory: [{ book: 'Exo', chapter: 2 }],
    });
    render(<PanelContainer />);

    closePanel();

    expect(useBibleStore.getState().currentBook).toBe('Exo');
    expect(useBibleStore.getState().currentChapter).toBe(2);
    expect(active()).toBe('discovery');
  });

  it('opens Discover when Settings closes on a wide layout with the flag set', () => {
    setup('read', 'horizontal', 'settings');
    useDiscoveryPrefsStore.setState({ discoverPanelOpen: true });
    render(<PanelContainer />);

    closePanel();

    expect(active()).toBe('discovery');
  });

  it('does not open Discover when the flag is clear and there is nothing to return to', () => {
    setup('read', 'horizontal', 'settings');
    render(<PanelContainer />);

    closePanel();

    expect(active()).toBeNull();
  });

  it('does not open Discover when Settings closes on a narrow layout with nothing to return to', () => {
    setup('read', 'vertical', 'settings');
    render(<PanelContainer />);

    closePanel();

    expect(active()).toBeNull();
  });

  it('does not return to Discover in Study', () => {
    setup('study', 'horizontal', 'discovery');
    usePanelStore.getState().openPanel('settings');
    render(<PanelContainer />);

    closePanel();

    expect(active()).toBeNull();
  });

  it('does not return when switchMode closes the panel', () => {
    setup('study', 'horizontal', 'discovery');
    usePanelStore.getState().openPanel('observe');
    render(<PanelContainer />);

    act(() => switchMode('read'));

    expect(active()).toBeNull();
    expect(flag()).toBe(false);
  });

  it('closes the Key Words panel when a preset is created and it is not pinned', () => {
    setup('study', 'horizontal', 'keywords');
    render(<PanelContainer />);

    fireEvent.click(screen.getByText('preset-created'));

    expect(active()).toBeNull();
  });

  it('keeps a pinned Key Words panel open when a preset is created', () => {
    setup('read', 'horizontal', 'keywords');
    usePanelStore.setState({ isPinned: true });
    render(<PanelContainer />);

    fireEvent.click(screen.getByText('preset-created'));

    expect(active()).toBe('keywords');
  });

  it('returns to Discover when a preset is created over it', () => {
    setup('read', 'vertical', 'discovery');
    usePanelStore.getState().openPanel('keywords');
    render(<PanelContainer />);

    fireEvent.click(screen.getByText('preset-created'));

    expect(active()).toBe('discovery');
  });
});

describe('PanelContainer pin button', () => {
  afterEach(() => {
    cleanup();
    usePanelStore.setState({ isPinned: false });
  });

  it('is offered on panels that can close themselves, not on Discover', () => {
    setup('read', 'horizontal', 'discovery');
    const { unmount } = render(<PanelContainer />);
    expect(screen.queryByLabelText('Pin panel')).toBeNull();
    unmount();

    setup('read', 'horizontal', 'keywords');
    render(<PanelContainer />);
    fireEvent.click(screen.getByLabelText('Pin panel'));
    expect(screen.queryByLabelText('Unpin panel')).not.toBeNull();
  });
});

describe('PanelContainer tour target', () => {
  afterEach(cleanup);

  it('marks the root with data-discover-panel only while Discover is showing', () => {
    setup('read', 'horizontal', 'discovery');
    const { container, unmount } = render(<PanelContainer />);
    expect(container.querySelector('[data-discover-panel]')).not.toBeNull();
    unmount();

    setup('read', 'horizontal', 'settings');
    const other = render(<PanelContainer />);
    expect(other.container.querySelector('[data-discover-panel]')).toBeNull();
  });
});

describe('PanelContainer opening Observe to add a time', () => {
  afterEach(cleanup);

  const request = (verse: number) =>
    act(() => usePanelStore.getState().openPanel('observe', {
      observeInitialTab: 'time',
      observeAutoCreate: true,
      observeVerseRef: { book: 'John', chapter: 15, verse },
    }));
  const lastProps = () => observeProps.mock.lastCall![0];

  it('passes on the verse, and each request as a new one', () => {
    setup('study', 'horizontal');
    render(<PanelContainer />);

    request(2);
    const first = lastProps();
    expect(first).toMatchObject({ initialTab: 'time', autoCreate: true, verseRef: { verse: 2 } });
    request(3);
    expect(lastProps()).toMatchObject({ autoCreate: true, verseRef: { verse: 3 } });
    expect(lastProps().openRequestId).not.toBe(first.openRequestId);
  });

  it('does not repeat the request after the panel was collapsed', () => {
    setup('study', 'horizontal');
    render(<PanelContainer />);
    request(2);

    act(() => usePanelStore.getState().setCollapsed(true));
    act(() => usePanelStore.getState().setCollapsed(false));

    expect(lastProps()).toMatchObject({ initialTab: 'time', autoCreate: false });
  });
});
