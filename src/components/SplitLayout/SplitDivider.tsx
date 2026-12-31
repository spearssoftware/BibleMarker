import { useEffect, useCallback, useRef } from 'react';
import { usePanelStore } from '@/stores/panelStore';
import { DIVIDER_PX, HANDLE_PX, SIDE_HANDLE_PX } from './sizes';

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
  /** Set while the panel is closed: the divider becomes a handle that opens it by tap, key or a drag into the page. */
  onPullOpen?: () => void;
  /** Set while the open panel can be closed by a tap on the divider. Otherwise a tap changes its size. */
  onTapClose?: () => void;
}

export function SplitDivider({ containerRef, onPullOpen, onTapClose }: SplitDividerProps) {
  const { orientation, setSplitRatio, setDragging, isDragging } = usePanelStore();
  const isHorizontal = orientation === 'horizontal';
  // A drag that ends on the divider is followed by a click, which must not count as a tap.
  const draggedRef = useRef(false);

  // Guard body user-select with lifecycle cleanup (safe if component unmounts mid-drag)
  useEffect(() => {
    if (!isDragging) return;
    document.body.style.userSelect = 'none';
    return () => { document.body.style.userSelect = ''; };
  }, [isDragging]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggedRef.current = false;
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
        draggedRef.current = true;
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
      // A tap that opens or closes does so through onClick, which screen readers also fire.
      if (!pulling && !onTapClose && !movedEnough && elapsed < TAP_TIMEOUT_MS) {
        setSplitRatio(nextSnap(usePanelStore.getState().splitRatio));
      }
      cleanup();
    };

    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', cleanup);
  }, [isHorizontal, setSplitRatio, setDragging, containerRef, onPullOpen, onTapClose]);

  const closed = onPullOpen !== undefined;
  const onTap = onPullOpen ?? onTapClose;
  const handleClick = () => {
    if (!draggedRef.current) onTap?.();
    draggedRef.current = false;
  };
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onTap?.();
  };
  const stateProps = onTap
    ? {
        role: 'button',
        tabIndex: 0,
        'aria-label': closed ? 'Open Discover' : 'Close Discover',
        'aria-expanded': !closed,
        ...(closed ? { 'data-discover-handle': true } : {}),
        onClick: handleClick,
        onKeyDown: handleKeyDown,
      }
    : {
        role: 'separator',
        'aria-orientation': isHorizontal ? 'vertical' as const : 'horizontal' as const,
        'aria-label': 'Resize panels',
      };

  let surface: string;
  if (closed) {
    // The pseudo-element widens the touch area around the grip without taking space from the text.
    surface = `cursor-pointer bg-scripture-surface border-scripture-border/30 hover:bg-scripture-elevated before:absolute ${
      isHorizontal
        ? 'border-l before:-left-3 before:right-0 before:top-1/2 before:h-28 before:-translate-y-1/2'
        : 'border-t before:-top-5 before:bottom-0 before:left-1/2 before:w-28 before:-translate-x-1/2'
    }`;
  } else {
    surface = `${isHorizontal ? 'cursor-col-resize' : 'cursor-row-resize'} ${
      isDragging ? 'bg-scripture-accent' : 'bg-scripture-border/30 hover:bg-scripture-border/60'
    }`;
    if (onTapClose) {
      surface += ` z-10 before:absolute ${
        isHorizontal
          ? 'before:-inset-x-3.5 before:top-1/2 before:h-28 before:-translate-y-1/2'
          : 'before:-inset-y-3.5 before:left-1/2 before:w-28 before:-translate-x-1/2'
      }`;
    }
  }
  const handleThickness = isHorizontal ? SIDE_HANDLE_PX : HANDLE_PX;
  const thickness = closed ? handleThickness : DIVIDER_PX;

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 transition-colors ${surface}`}
      style={{ [isHorizontal ? 'width' : 'height']: thickness, touchAction: 'none' }}
      onPointerDown={handlePointerDown}
      {...stateProps}
    >
      {isHorizontal && onTap ? (
        <div
          className={`flex h-14 w-6 shrink-0 items-center justify-center rounded-full border shadow-sm transition-colors ${
            closed ? 'mr-3' : ''
          } ${
            isDragging
              ? 'border-scripture-accent bg-scripture-accent text-scripture-onAccent'
              : 'border-scripture-border bg-scripture-elevated text-scripture-text'
          }`}
        >
          <svg
            width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          >
            <path d={closed ? 'M10 3 5 8l5 5' : 'm6 3 5 5-5 5'} />
          </svg>
        </div>
      ) : (
        <div
          className={`${isHorizontal ? 'w-1 h-8' : 'h-1 w-8'} rounded-full transition-colors ${
            isDragging ? 'bg-scripture-accent' : 'bg-scripture-muted/50'
          }`}
        />
      )}
    </div>
  );
}
