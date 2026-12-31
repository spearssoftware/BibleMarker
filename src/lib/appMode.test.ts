/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  bottomBarVisible,
  chooseInitialMode,
  discoverHandleOffered,
  getEffectiveMode,
  modeDescription,
  closePanelFromUser,
  openDiscoverPanel,
  switchMode,
  toggleDiscoverPanel,
  translationBandVisible,
  verseMenuItems,
  verseNumbersVisible,
} from './appMode';
import { FLAG_KEYS, DEFAULT_FLAGS } from './feature-flags';
import { initTelemetry, shutdownTelemetry } from './telemetry';
import { useAppModeStore, type AppMode } from '@/stores/appModeStore';
import { useFeatureFlagsStore } from '@/stores/featureFlagsStore';
import { usePlanPageStore } from '@/stores/planPageStore';
import { usePanelStore } from '@/stores/panelStore';
import { useDiscoveryPrefsStore } from '@/stores/discoveryPrefsStore';
import { useDiscoveryStore } from '@/stores/discoveryStore';
import { useAnnotationStore } from '@/stores/annotationStore';
import { usePreferencesStore } from '@/stores/preferencesStore';

vi.mock('./feature-flags', async importOriginal => ({
  ...(await importOriginal<typeof import('./feature-flags')>()),
  platformTag: () => 'ios',
}));

interface EventsBody {
  events: { name: string; feature?: string }[];
}

describe('getEffectiveMode', () => {
  it('treats an unset mode as Read', () => {
    useAppModeStore.setState({ mode: null });
    expect(getEffectiveMode()).toBe('read');
    useAppModeStore.setState({ mode: 'study' });
    expect(getEffectiveMode()).toBe('study');
  });
});

describe('modeDescription', () => {
  it('mentions Discover in Read only while the kill switch is on', () => {
    expect(modeDescription('read', true)).toContain('Discover');
    expect(modeDescription('read', false)).not.toContain('Discover');
  });
});

describe('chooseInitialMode', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  async function sentEvents(): Promise<{ name: string; feature?: string }[]> {
    await shutdownTelemetry();
    return fetchMock.mock.calls.flatMap(call => {
      const init = call[1] as RequestInit;
      return (JSON.parse(init.body as string) as EventsBody).events;
    });
  }

  beforeEach(() => {
    vi.stubGlobal('__APP_VERSION__', '9.9.9');
    fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
    usePreferencesStore.setState({ telemetryEnabled: true });
    initTelemetry();
    useFeatureFlagsStore.setState({ flags: { ...DEFAULT_FLAGS, [FLAG_KEYS.discoveryEnabled]: true } });
    useAppModeStore.setState({ mode: null, modesBannerPending: true });
    usePanelStore.setState({ activePanel: null, returnPanel: null, isCollapsed: false, orientation: 'vertical' });
  });

  afterEach(async () => {
    await shutdownTelemetry();
    vi.unstubAllGlobals();
    usePreferencesStore.setState({ telemetryEnabled: false });
  });

  it.each(['read', 'plan', 'study'] as const)(
    'sets %s from an unset mode, clears the banner and sends one event',
    async mode => {
      chooseInitialMode(mode);

      expect(useAppModeStore.getState().mode).toBe(mode);
      expect(useAppModeStore.getState().modesBannerPending).toBe(false);
      expect(await sentEvents()).toEqual([{ name: 'mode_chosen', feature: `mode_${mode}` }]);
    }
  );

  it('behaves as switchMode when a mode is stored, closing an unoffered panel', async () => {
    useAppModeStore.setState({ mode: 'study' });
    usePanelStore.setState({ activePanel: 'observe' });

    chooseInitialMode('read');

    expect(useAppModeStore.getState().mode).toBe('read');
    expect(usePanelStore.getState().activePanel).toBeNull();
    expect(useAppModeStore.getState().modesBannerPending).toBe(false);
    expect(await sentEvents()).toEqual([{ name: 'mode_chosen', feature: 'mode_read' }]);
  });
});

describe('switchMode', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  async function sentEvents(): Promise<{ name: string; feature?: string }[]> {
    await shutdownTelemetry();
    return fetchMock.mock.calls.flatMap(call => {
      const init = call[1] as RequestInit;
      return (JSON.parse(init.body as string) as EventsBody).events;
    });
  }

  function setDiscoveryFlag(enabled: boolean) {
    useFeatureFlagsStore.setState({
      flags: { ...DEFAULT_FLAGS, [FLAG_KEYS.discoveryEnabled]: enabled },
    });
  }

  beforeEach(() => {
    vi.stubGlobal('__APP_VERSION__', '9.9.9');
    fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
    usePreferencesStore.setState({ telemetryEnabled: true });
    initTelemetry();
    setDiscoveryFlag(true);
    useAppModeStore.setState({ mode: 'read', modesBannerPending: false });
    usePanelStore.setState({ activePanel: null, returnPanel: null, isCollapsed: false, orientation: 'vertical' });
    useDiscoveryPrefsStore.setState({ discoverPanelOpen: false });
    useDiscoveryStore.setState({ lens: null });
    useAnnotationStore.setState({ selection: null, isSelecting: false });
  });

  afterEach(async () => {
    await shutdownTelemetry();
    vi.unstubAllGlobals();
    usePreferencesStore.setState({ telemetryEnabled: false });
  });

  it('sets the mode and sends mode_chosen with the matching feature', async () => {
    switchMode('study');

    expect(useAppModeStore.getState().mode).toBe('study');
    expect(await sentEvents()).toEqual([{ name: 'mode_chosen', feature: 'mode_study' }]);
  });

  it('does nothing when the mode is already stored', async () => {
    switchMode('read');

    expect(useAppModeStore.getState().mode).toBe('read');
    expect(await sentEvents()).toEqual([]);
  });

  it('does nothing when the target is already the effective mode', async () => {
    setDiscoveryFlag(false);
    useAppModeStore.setState({ mode: 'read' });
    usePanelStore.setState({ activePanel: 'discovery' });

    switchMode('read');

    expect(useAppModeStore.getState().mode).toBe('read');
    expect(usePanelStore.getState().activePanel).toBe('discovery');
    expect(await sentEvents()).toEqual([]);
  });

  it.each([
    ['read', 'study'],
    ['study', 'read'],
  ] as const)('closes the Key Words panel when switching %s to %s', (from, to) => {
    useAppModeStore.setState({ mode: from });
    usePanelStore.setState({ activePanel: 'keywords' });

    switchMode(to);

    expect(usePanelStore.getState().activePanel).toBeNull();
  });

  it('opens Plan on its page, closing the panel that went with the text', () => {
    useAppModeStore.setState({ mode: 'read' });
    usePanelStore.setState({ activePanel: 'discovery' });
    usePlanPageStore.setState({ open: false });

    switchMode('plan');

    expect(usePlanPageStore.getState().open).toBe(true);
    expect(usePanelStore.getState().activePanel).toBeNull();
  });

  it('clears the selected words when Plan is chosen again while reading', () => {
    useAppModeStore.setState({ mode: 'plan' });
    usePlanPageStore.setState({ open: false });
    const clearSelection = vi.spyOn(useAnnotationStore.getState(), 'clearSelection');

    switchMode('plan');

    expect(usePlanPageStore.getState().open).toBe(true);
    expect(clearSelection).toHaveBeenCalled();
    clearSelection.mockRestore();
  });

  it('closes a panel the new mode does not offer', () => {
    useAppModeStore.setState({ mode: 'study' });
    usePanelStore.setState({ activePanel: 'observe' });

    switchMode('read');

    expect(usePanelStore.getState().activePanel).toBeNull();
  });

  it('keeps a panel the new mode offers', () => {
    useAppModeStore.setState({ mode: 'study' });
    usePanelStore.setState({ activePanel: 'discovery' });

    switchMode('read');

    expect(usePanelStore.getState().activePanel).toBe('discovery');
  });

  it('closes the Discover panel when the kill switch is off, even entering Study', () => {
    setDiscoveryFlag(false);
    usePanelStore.setState({ activePanel: 'discovery' });

    switchMode('study');

    expect(usePanelStore.getState().activePanel).toBeNull();
  });

  it('clears the Discover lens and the text selection', () => {
    useDiscoveryStore.setState({ lens: 'connectors' });
    useAnnotationStore.setState({
      selection: { text: 'word' } as never,
      isSelecting: true,
    });

    switchMode('study');

    expect(useDiscoveryStore.getState().lens).toBeNull();
    expect(useAnnotationStore.getState().selection).toBeNull();
    expect(useAnnotationStore.getState().isSelecting).toBe(false);
  });

  it('blurs the focused element', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    expect(document.activeElement).toBe(input);

    switchMode('study');

    expect(document.activeElement).not.toBe(input);
    input.remove();
  });

  it('does not set the Discover flag or return when it closes a panel', () => {
    useAppModeStore.setState({ mode: 'study' });
    usePanelStore.setState({ activePanel: 'observe', returnPanel: 'discovery', orientation: 'horizontal' });

    switchMode('read');

    expect(usePanelStore.getState().activePanel).toBeNull();
    expect(useDiscoveryPrefsStore.getState().discoverPanelOpen).toBe(false);
  });

  it('sends no event when telemetry is off', async () => {
    usePreferencesStore.setState({ telemetryEnabled: false });

    switchMode('study');

    expect(await sentEvents()).toEqual([]);
  });
});

describe('bottomBarVisible', () => {
  it.each([
    ['read', false],
    ['study', true],
  ] as const)('mode %s is %s', (mode, expected) => {
    expect(bottomBarVisible(mode)).toBe(expected);
  });
});

describe('discoverHandleOffered', () => {
  const cases: [AppMode, boolean, boolean][] = [
    ['read', true, true],
    ['read', false, false],
    ['study', true, false],
    ['study', false, false],
  ];

  it.each(cases)('mode %s with the kill switch at %s is %s', (mode, enabled, expected) => {
    expect(discoverHandleOffered(mode, enabled)).toBe(expected);
  });
});

describe('Discover panel actions', () => {
  beforeEach(() => {
    useFeatureFlagsStore.setState({
      flags: { ...DEFAULT_FLAGS, [FLAG_KEYS.discoveryEnabled]: true },
    });
    useAppModeStore.setState({ mode: 'read', modesBannerPending: false });
    usePanelStore.setState({
      activePanel: null,
      returnPanel: null,
      isCollapsed: false,
      isPinned: false,
      orientation: 'horizontal',
    });
    useDiscoveryPrefsStore.setState({ discoverPanelOpen: false });
  });

  const flag = () => useDiscoveryPrefsStore.getState().discoverPanelOpen;
  const active = () => usePanelStore.getState().activePanel;

  describe('openDiscoverPanel', () => {
    it.each([
      ['read', 'horizontal', true],
      ['read', 'vertical', false],
      ['study', 'horizontal', false],
    ] as const)('in %s at %s orientation remembers it: %s', (mode, orientation, remembered) => {
      useAppModeStore.setState({ mode });
      usePanelStore.setState({ orientation });

      openDiscoverPanel();

      expect(active()).toBe('discovery');
      expect(flag()).toBe(remembered);
    });
  });

  describe('closePanelFromUser', () => {
    it('does not return to Discover when the kill switch is off', () => {
      useFeatureFlagsStore.setState({ flags: { ...DEFAULT_FLAGS, [FLAG_KEYS.discoveryEnabled]: false } });
      useDiscoveryPrefsStore.setState({ discoverPanelOpen: true });
      usePanelStore.setState({ activePanel: 'settings', returnPanel: 'discovery' });

      closePanelFromUser();

      expect(active()).toBeNull();
    });
  });

  describe('toggleDiscoverPanel', () => {
    beforeEach(() => useAppModeStore.setState({ mode: 'study' }));

    it('opens and closes the panel without touching the choice made in Read', () => {
      useDiscoveryPrefsStore.setState({ discoverPanelOpen: true });

      toggleDiscoverPanel();
      expect(active()).toBe('discovery');

      toggleDiscoverPanel();
      expect(active()).toBeNull();
      expect(flag()).toBe(true);
    });

    it('expands a collapsed panel', () => {
      usePanelStore.setState({ activePanel: 'discovery', isCollapsed: true });

      toggleDiscoverPanel();

      expect(active()).toBe('discovery');
      expect(usePanelStore.getState().isCollapsed).toBe(false);
    });

    it('replaces another panel with Discover', () => {
      usePanelStore.setState({ activePanel: 'settings' });

      toggleDiscoverPanel();

      expect(active()).toBe('discovery');
    });
  });
});

describe('verseMenuItems', () => {
  it.each<[AppMode, string[]]>([
    ['read', ['note', 'crossRefs', 'originalLanguage']],
    ['study', ['heading', 'note', 'observation', 'time', 'crossRefs', 'originalLanguage']],
  ])('lists the %s items', (mode, items) => {
    expect([...verseMenuItems(mode)].sort()).toEqual([...items].sort());
  });
});

describe('verseNumbersVisible', () => {
  it.each<[AppMode, boolean, boolean]>([
    ['read', true, true],
    ['read', false, false],
    ['study', false, true],
    ['study', true, true],
  ])('mode %s with the preference %s is %s', (mode, preference, expected) => {
    expect(verseNumbersVisible(mode, preference)).toBe(expected);
  });
});

describe('translationBandVisible', () => {
  it.each<[AppMode, number, boolean, boolean]>([
    ['read', 0, false, false],
    ['read', 1, false, false],
    ['read', 1, true, true],
    ['read', 2, false, true],
    ['read', 3, false, true],
    ['read', 2, true, true],
    ['study', 1, false, true],
    ['study', 2, false, true],
  ])('mode %s with %s translation(s), error %s is %s', (mode, count, hasError, expected) => {
    expect(translationBandVisible(mode, count, hasError)).toBe(expected);
  });
});
