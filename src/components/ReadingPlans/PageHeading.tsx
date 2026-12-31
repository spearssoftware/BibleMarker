import { useEffect, useRef, type ReactNode } from 'react';

/** Whether the reader is typing somewhere outside the plan page, such as in Search while a sync comes in. */
function busyElsewhere(): boolean {
  const active = document.activeElement;
  return (
    active !== null &&
    active.closest('[data-plan-page], [inert]') === null &&
    active.closest('input, textarea, select, [role="dialog"]') !== null
  );
}

/** Moves focus to the heading of the view that just opened, which also reads it out. */
export function PageHeading({ children, className = 'text-2xl' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!busyElsewhere()) ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <h2 ref={ref} tabIndex={-1} className={`font-semibold text-scripture-text outline-none! ${className}`}>
      {children}
    </h2>
  );
}
