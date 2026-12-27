import { useEffect, useCallback } from 'react';
import { usePanelStore } from '@/stores/panelStore';

const MIN_RATIO = 0.05;
const MAX_RATIO = 0.95;
const TAP_THRESHOLD_PX = 5;
const TAP_TIMEOUT_MS = 300;
const SNAP_TOLERANCE = 0.01;

// Tap snap points. First tap from any non-snap position goes to SNAP_CYCLE[0];
// subsequent taps ping-pong between entries. Kept to two positions so a tap
// can never shrink the panel to a near-invisible strip.
const SNAP_CYCLE = [0.5, 0.25];

// A pull released with less panel than this settles at a readable size.
const MAX_PULLED_RATIO = 0.8;

function nextSnap(current: number): number {
  const idx = SNAP_CYCLE.findIndex((p) => Math.abs(current - p) < SNAP_TOLERANCE);
  if (idx === -1) return SNAP_CYCLE[0];
  return SNAP_CYCLE[(idx + 1) % SNAP_CYCLE.length];
}

interface SplitDividerProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  /** Set while the panel is closed: the divider becomes a handle that opens it by tap, key or upward drag. */
  onPullOpen?: () => void;
}

export function SplitDivider({ containerRef, onPullOpen }: SplitDividerProps) {
  const { orientation, setSplitRatio, setDragging, isDragging } = usePanelStore();
  const isHorizontal = orientation === 'horizontal';

  // Guard body user-select with lifecycle cleanup (safe if component unmounts mid-drag)
  useEffect(() => {
    if (!isDragging) return;
    document.body.style.userSelect = 'none';
    return () => { document.body.style.userSelect = ''; };
  }, [isDragging]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const containerSize = isHorizontal ? rect.width : rect.height;
    if (containerSize === 0) return;

    const startPos = isHorizontal ? e.clientX : e.clientY;
    const startTime = Date.now();
    const savedRatio = usePanelStore.getState().splitRatio;
    const pulling = onPullOpen !== undefined;
    const startRatio = pulling ? 1 : savedRatio;
    let movedEnough = false;

    const onPointerMove = (moveEvent: PointerEvent) => {
      const currentPos = isHorizontal ? moveEvent.clientX : moveEvent.clientY;
      const delta = currentPos - startPos;
      if (!movedEnough) {
        if (pulling ? delta >= -TAP_THRESHOLD_PX : Math.abs(delta) <= TAP_THRESHOLD_PX) return;
        movedEnough = true;
        onPullOpen?.();
        setDragging(true);
      }
      const newRatio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, startRatio + delta / containerSize));
      setSplitRatio(newRatio);
    };

    const cleanup = () => {
      if (pulling && movedEnough && usePanelStore.getState().splitRatio > MAX_PULLED_RATIO) {
        setSplitRatio(savedRatio > MAX_PULLED_RATIO ? SNAP_CYCLE[0] : savedRatio);
      }
      setDragging(false);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointercancel', cleanup);
    };

    const onPointerUp = () => {
      const elapsed = Date.now() - startTime;
      // A tap on the closed handle opens through onClick, which screen readers also fire.
      if (!pulling && !movedEnough && elapsed < TAP_TIMEOUT_MS) {
        setSplitRatio(nextSnap(usePanelStore.getState().splitRatio));
      }
      cleanup();
    };

    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', cleanup);
  }, [isHorizontal, setSplitRatio, setDragging, containerRef, onPullOpen]);

  if (isHorizontal) {
    return (
      <div
        className={`relative flex items-center justify-center shrink-0 cursor-col-resize transition-colors ${
          isDragging ? 'bg-scripture-accent' : 'bg-scripture-border/30 hover:bg-scripture-border/60'
        }`}
        style={{ width: '4px', touchAction: 'none', padding: '0 6px', boxSizing: 'content-box' }}
        onPointerDown={handlePointerDown}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize panels"
      >
        <div
          className={`w-1 h-8 rounded-full transition-colors ${
            isDragging ? 'bg-scripture-accent' : 'bg-scripture-muted/50'
          }`}
        />
      </div>
    );
  }

  const closed = onPullOpen !== undefined;
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onPullOpen?.();
  };
  const stateProps = closed
    ? {
        role: 'button',
        tabIndex: 0,
        'aria-label': 'Open Discover',
        'aria-expanded': false,
        'data-discover-handle': true,
        onClick: onPullOpen,
        onKeyDown: handleKeyDown,
      }
    : { role: 'separator', 'aria-orientation': 'horizontal' as const, 'aria-label': 'Resize panels' };

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 transition-colors ${
        closed
          // The pseudo-element widens the touch area around the grip without taking space from the text.
          ? 'cursor-pointer bg-scripture-surface border-t border-scripture-border/30 hover:bg-scripture-elevated before:absolute before:-top-5 before:bottom-0 before:left-1/2 before:w-28 before:-translate-x-1/2'
          : `cursor-row-resize ${isDragging ? 'bg-scripture-accent' : 'bg-scripture-border/30 hover:bg-scripture-border/60'}`
      }`}
      style={closed
        ? { height: '24px', touchAction: 'none' }
        : { height: '4px', touchAction: 'none', padding: '6px 0', boxSizing: 'content-box' }}
      onPointerDown={handlePointerDown}
      {...stateProps}
    >
      <div
        className={`h-1 ${closed ? 'w-10' : 'w-8'} rounded-full transition-colors ${
          isDragging ? 'bg-scripture-accent' : 'bg-scripture-muted/50'
        }`}
      />
    </div>
  );
}
