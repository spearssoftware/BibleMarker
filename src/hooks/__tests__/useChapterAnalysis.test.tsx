/** @vitest-environment jsdom */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';
import { useChapterAnalysis } from '../useChapterAnalysis';
import { useActiveChapterStore } from '@/stores/activeChapterStore';
import { useAppModeStore } from '@/stores/appModeStore';
import { useDiscoveryStore } from '@/stores/discoveryStore';
import { usePanelStore } from '@/stores/panelStore';
import { DEFAULT_DISCOVERY_THRESHOLDS } from '@/lib/chapterAnalysis';
import { makeChapterAnalysis } from '@/lib/__test__/factories';

let discoveryEnabled = true;
vi.mock('@/lib/discovery-config', () => ({
  useDiscoveryEnabled: () => discoveryEnabled,
  useDiscoveryConfig: () => DEFAULT_DISCOVERY_THRESHOLDS,
}));

const analysis = makeChapterAnalysis();
vi.mock('@/lib/chapterAnalysis', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/chapterAnalysis')>()),
  analyzeChapter: () => analysis,
}));

describe('useChapterAnalysis', () => {
  beforeEach(() => {
    discoveryEnabled = true;
    useAppModeStore.setState({ mode: 'read' });
    usePanelStore.setState({ activePanel: null });
    useDiscoveryStore.setState({ lens: null });
    useActiveChapterStore.setState({ book: 'Gen', chapter: 1, translationId: 'sword-NASB', verses: [] });
  });
  afterEach(cleanup);

  const analyze = () => renderHook(() => useChapterAnalysis('Gen', 1, 'sword-NASB')).result.current;

  it('does no analysis in Read while nothing shows it', () => {
    expect(analyze()).toBeNull();
  });

  it('analyzes in Read while the Discover panel is open', () => {
    usePanelStore.setState({ activePanel: 'discovery' });
    expect(analyze()).toBe(analysis);
  });

  it('analyzes in Read while a lens is on with the panel closed', () => {
    useDiscoveryStore.setState({ lens: 'connectors' });
    expect(analyze()).toBe(analysis);
  });

  it('analyzes the active chapter in Study', () => {
    useAppModeStore.setState({ mode: 'study' });
    expect(analyze()).toBe(analysis);
  });

  it('does no analysis when the kill switch is off', () => {
    discoveryEnabled = false;
    usePanelStore.setState({ activePanel: 'discovery' });
    expect(analyze()).toBeNull();
  });
});
