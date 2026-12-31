/**
 * SheetAction, SheetActionGroup
 *
 * The choices in the reader's bottom sheets: a caption over a row of equal
 * tiles, each an icon and a word.
 */

import type { ReactNode, Ref } from 'react';
import type { Icon } from '@phosphor-icons/react';

interface SheetActionProps {
  icon: Icon;
  label: string;
  /** Longer name for assistive tech, when the word alone is ambiguous. */
  ariaLabel?: string;
  onSelect: () => void;
  /** Set when the tile opens a list below it. */
  expanded?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

export function SheetAction({ icon: Glyph, label, ariaLabel, onSelect, expanded, ref }: SheetActionProps) {
  return (
    <button
      ref={ref}
      type="button"
      role="menuitem"
      aria-label={ariaLabel}
      aria-expanded={expanded}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onSelect();
      }}
      className={`flex min-h-[52px] min-w-0 items-center justify-center gap-1.5 rounded-2xl px-1 py-2 font-ui text-[13px] font-medium
                  transition-colors
                  ${expanded
                    ? 'bg-scripture-accent text-scripture-onAccent'
                    : 'bg-scripture-elevated text-scripture-text hover:bg-scripture-border/50'}`}
    >
      <Glyph size={20} className="flex-shrink-0" aria-hidden />
      <span>{label}</span>
    </button>
  );
}

export function SheetActionGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <div className="pb-1.5 pt-2 font-ui text-[13px] font-medium text-scripture-muted">{title}</div>
      <div className="grid grid-flow-col auto-cols-fr gap-2">{children}</div>
    </div>
  );
}
