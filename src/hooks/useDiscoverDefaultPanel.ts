import { useEffect } from 'react';
import { useEffectiveMode } from '@/lib/appMode';
import { useDiscoveryEnabled } from '@/lib/discovery-config';
import { useDiscoveryPrefsStore } from '@/stores/discoveryPrefsStore';
import { usePanelStore } from '@/stores/panelStore';

/**
 * Restores the Discover panel in Read on a wide layout when the reader last
 * left it open there.
 * Call it after `useLayoutOrientation()` in the same component: `wide` is a
 * dependency only, because the render-time value can be a stale persisted
 * orientation that the layout hook corrects in the same commit.
 */
export function useDiscoverDefaultPanel(): void {
  const effectiveMode = useEffectiveMode();
  const wide = usePanelStore(state => state.orientation === 'horizontal');
  const discoveryEnabled = useDiscoveryEnabled();
  const discoverPanelOpen = useDiscoveryPrefsStore(state => state.discoverPanelOpen);

  useEffect(() => {
    if (effectiveMode !== 'read' || !discoveryEnabled || !discoverPanelOpen) return;
    const { orientation, activePanel, openPanel } = usePanelStore.getState();
    if (orientation !== 'horizontal' || activePanel !== null) return;
    openPanel('discovery');
  }, [effectiveMode, wide, discoveryEnabled, discoverPanelOpen]);
}
