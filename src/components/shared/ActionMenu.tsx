/**
 * ActionMenu
 *
 * The "more" button at the end of a list row, with the row's actions in a small
 * menu. Portaled, because the lists that use it scroll and clip.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { DotsThreeIcon, PencilSimpleIcon, TrashIcon, type Icon } from '@phosphor-icons/react';
import { Z_INDEX } from '@/lib/modalConstants';
import { IconButton } from './IconButton';

export interface ActionMenuItem {
  label: string;
  icon: Icon;
  onSelect: () => void;
  destructive?: boolean;
}

interface ActionMenuProps {
  /** What the actions apply to, e.g. "Actions for abide". */
  label: string;
  items: readonly ActionMenuItem[];
  disabled?: boolean;
}

const ITEM_HEIGHT = 44;
const GAP = 4;

export function ActionMenu({ label, items, disabled }: ActionMenuProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const open = position !== null;

  const close = useCallback((returnFocus: boolean) => {
    setPosition(null);
    if (returnFocus) anchorRef.current?.querySelector('button')?.focus();
  }, []);

  const toggle = () => {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (open || !rect) return close(false);
    const height = items.length * ITEM_HEIGHT + 8;
    const right = Math.max(8, window.innerWidth - rect.right);
    const fitsBelow = rect.bottom + GAP + height <= window.innerHeight - 8;
    setPosition(fitsBelow
      ? { top: rect.bottom + GAP, right }
      : { bottom: window.innerHeight - rect.top + GAP, right });
  };

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector('button')?.focus({ preventScroll: true });
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menuRef.current?.contains(target) && !anchorRef.current?.contains(target)) close(false);
    };
    // Captured, so Escape closes the menu and not the panel under it.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close(true);
    };
    const onMove = () => close(false);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [open, close]);

  const handleMenuKeys = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') return close(true);
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const buttons = Array.from(menuRef.current?.querySelectorAll('button') ?? []);
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(index + step + buttons.length) % buttons.length]?.focus();
  };

  return (
    <span ref={anchorRef} className="flex-shrink-0">
      <IconButton
        icon={DotsThreeIcon}
        weight="bold"
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={toggle}
      />
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          onKeyDown={handleMenuKeys}
          className="fixed min-w-44 rounded-2xl bg-scripture-surface py-1 font-ui shadow-modal ring-1 ring-scripture-border/50 dark:shadow-modal-dark"
          style={{ ...position, zIndex: Z_INDEX.MODAL }}
        >
          {items.map(({ label: itemLabel, icon: Glyph, onSelect, destructive }) => (
            <button
              key={itemLabel}
              type="button"
              role="menuitem"
              onClick={() => {
                close(true);
                onSelect();
              }}
              className={`flex h-11 w-full items-center gap-3 px-4 text-left text-sm transition-colors hover:bg-scripture-elevated
                          ${destructive ? 'text-scripture-error' : 'text-scripture-text'}`}
            >
              <Glyph size={20} aria-hidden />
              {itemLabel}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </span>
  );
}

interface EditDeleteMenuProps {
  /** The thing being edited or deleted, e.g. a word or a verse. */
  name: string;
  onEdit: () => void;
  onDelete: () => void;
  disabled?: boolean;
}

/** The usual row menu: Edit, then Delete. */
export function EditDeleteMenu({ name, onEdit, onDelete, disabled }: EditDeleteMenuProps) {
  return (
    <ActionMenu
      label={`Actions for ${name}`}
      disabled={disabled}
      items={[
        { label: 'Edit', icon: PencilSimpleIcon, onSelect: onEdit },
        { label: 'Delete', icon: TrashIcon, onSelect: onDelete, destructive: true },
      ]}
    />
  );
}
