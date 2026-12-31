import { useRef, useState, useEffect, type ReactNode } from 'react';
import { useAnnotationStore } from '@/stores/annotationStore';
import { panelFillsPage, usePanelStore } from '@/stores/panelStore';
import { closePanelFromUser, openDiscoverPanel, topBarCanHide, useBottomBarVisible, useDiscoverHandleOffered, useEffectiveMode } from '@/lib/appMode';
import { track } from '@/lib/telemetry';
import { SplitDivider } from './SplitDivider';
import { DIVIDER_PX, HANDLE_PX, SIDE_HANDLE_PX } from './sizes';

const TOOLBAR_FALLBACK_PX = 60;
const MIN_PANE_PX = 40;

function openFromHandle() {
  // A collapsed Discover panel is reopened by this too.
  openDiscoverPanel();
  track('discovery_chip_tapped');
}

// Same as the panel header's close button.
function closeFromDivider() {
  useAnnotationStore.getState().clearSelection();
  closePanelFromUser();
}

function clampPaneSize(available: number, ratio: number, minPane: number): number {
  const raw = Math.round(available * ratio);
  const min = Math.min(minPane, available);
  const max = Math.max(available - minPane, min);
  return Math.max(min, Math.min(max, raw));
}

interface SplitLayoutProps {
  children: ReactNode;
  panel: ReactNode | null;
}

export function SplitLayout({ children, panel }: SplitLayoutProps) {
  const { activePanel, isCollapsed, splitRatio, orientation, isDragging } = usePanelStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState(0);
  const [toolbarHeight, setToolbarHeight] = useState(TOOLBAR_FALLBACK_PX);

  const barVisible = useBottomBarVisible();
  const showPanel = activePanel && !isCollapsed && panel;
  const fillsPage = usePanelStore(panelFillsPage) && !!showPanel;
  const isHorizontal = orientation === 'horizontal';
  const handleOffered = useDiscoverHandleOffered();
  const showHandle = handleOffered && !showPanel;
  // The handle comes back in the same place, so tapping it again closes what it opened.
  const tapCloses = handleOffered && activePanel === 'discovery';
  // Read's top bar overlays the page, so a side panel starts below it.
  const panelTopPad = topBarCanHide(useEffectiveMode()) && (isHorizontal || fillsPage) ? 'var(--top-chrome-inset, 0px)' : 0;

  // Measure container — reads orientation from store directly so the observer is stable
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        const horizontal = usePanelStore.getState().orientation === 'horizontal';
        setContainerSize(horizontal ? rect.width : rect.height);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Measure the fixed bottom toolbar so we can reserve space for it. The
  // toolbar uses position:fixed and overlays this layout; without reserving
  // its height the divider can be dragged behind it and become unreachable.
  useEffect(() => {
    const toolbar = document.querySelector<HTMLElement>('[data-marking-toolbar]');
    if (!toolbar) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setToolbarHeight(Math.max(rect.height, TOOLBAR_FALLBACK_PX));
    });
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  const handleSize = isHorizontal ? SIDE_HANDLE_PX : HANDLE_PX;
  const dividerSize = fillsPage ? 0 : showPanel ? DIVIDER_PX : showHandle ? handleSize : 0;
  const availableSize = containerSize - dividerSize;
  // MIN_PANE_PX keeps the divider grabbable even if the persisted ratio is
  // at an extreme or the toolbar measurement is briefly stale.
  const scriptureSize = showPanel && !fillsPage ? clampPaneSize(availableSize, splitRatio, MIN_PANE_PX) : availableSize;
  const panelSize = showPanel ? availableSize - scriptureSize : 0;

  const scriptureSizeStyle = containerSize > 0 && showPanel
    ? isHorizontal ? { width: scriptureSize } : { height: scriptureSize }
    : undefined;

  const panelSizeStyle = containerSize > 0
    ? isHorizontal ? { width: panelSize } : { height: panelSize }
    : undefined;

  // Publish the reader pane's inset (panel + divider or handle) as :root CSS variables so
  // viewport-fixed overlays outside this subtree — the chapter-turn arrows in
  // the bottom Toolbar — can hug the reading area instead of the panel edge.
  const panelInset = panelSize + dividerSize;
  const readerInsetRight = isHorizontal ? panelInset : 0;
  const readerInsetBottom = isHorizontal ? 0 : panelInset;
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--reader-inset-right', `${readerInsetRight}px`);
    root.style.setProperty('--reader-inset-bottom', `${readerInsetBottom}px`);
    return () => {
      root.style.removeProperty('--reader-inset-right');
      root.style.removeProperty('--reader-inset-bottom');
    };
  }, [readerInsetRight, readerInsetBottom]);

  // A handle at the bottom edge stays clear of it, where a drag belongs to the system.
  const bottomInset = showHandle && !isHorizontal
    ? 'max(env(safe-area-inset-bottom, 0px), 16px)'
    : 'env(safe-area-inset-bottom, 0px)';

  return (
    <div
      className="flex-1 min-h-0 flex flex-col"
      style={{ paddingBottom: barVisible ? toolbarHeight : bottomInset }}
    >
      <div
        ref={containerRef}
        className={`relative flex-1 min-h-0 flex ${isHorizontal ? 'flex-row' : 'flex-col'}`}
      >
        <div
          // Isolated while covered, so nothing in the page shows over the panel. The panel itself
          // stays in the root stacking order, or its dialogs would open under the bars.
          className={`relative min-h-0 min-w-0 shrink-0 ${fillsPage ? 'isolate' : ''}`}
          inert={fillsPage}
          style={{
            ...scriptureSizeStyle,
            flex: scriptureSizeStyle ? undefined : '1 0 0%',
          }}
        >
          <div
            className="absolute inset-0 overflow-hidden flex flex-col pl-safe-left pr-safe-right"
            role="main"
            aria-label="Bible reading area"
          >
            {children}
          </div>
        </div>

        {/* One element for both states, so a drag that opens the panel keeps its pointer. */}
        {(showPanel || showHandle) && !fillsPage && (
          <SplitDivider
            containerRef={containerRef}
            onPullOpen={showPanel ? undefined : openFromHandle}
            onTapClose={showPanel && tapCloses ? closeFromDivider : undefined}
          />
        )}

        {showPanel && (
          <div
            className={fillsPage ? 'absolute inset-0' : 'relative min-h-0 min-w-0 shrink-0'}
            style={fillsPage ? undefined : {
              ...panelSizeStyle,
              transition: isDragging ? undefined : isHorizontal ? 'width 300ms ease-out' : 'height 300ms ease-out',
            }}
          >
            <div className="absolute inset-0 overflow-hidden flex flex-col pr-safe-right" style={{ paddingTop: panelTopPad }}>
              {panel}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
