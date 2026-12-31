import { CaretRightIcon } from '@phosphor-icons/react';

/** The arrow on a row that opens and closes. The row's button owns `aria-expanded`. */
export function DisclosureCaret({ open }: { open: boolean }) {
  return (
    <CaretRightIcon
      size={14}
      weight="bold"
      aria-hidden
      className={`flex-shrink-0 text-scripture-muted motion-safe:transition-transform ${open ? 'rotate-90' : ''}`}
    />
  );
}
