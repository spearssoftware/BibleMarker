import { ReactNode } from 'react';

export type SegmentedSize = 'sm' | 'md' | 'bar';
export type SegmentedColumns = 2 | 3 | 4 | 5 | 6;

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Chip size. Defaults to `md`. `bar` is one joined switch as tall as the top bar's buttons. */
  size?: SegmentedSize;
  /** When set, lays out options in a grid with the given number of columns. Otherwise uses a flex row. */
  columns?: SegmentedColumns;
  ariaLabel?: string;
  className?: string;
}

const GRID_COLS_CLASSES: Record<SegmentedColumns, string> = {
  2: 'grid grid-cols-2 gap-2',
  3: 'grid grid-cols-3 gap-2',
  4: 'grid grid-cols-4 gap-2',
  5: 'grid grid-cols-5 gap-2',
  6: 'grid grid-cols-6 gap-2',
};

const SIZE_CLASSES: Record<SegmentedSize, string> = {
  sm: 'px-2 py-2.5 text-xs leading-tight',
  md: 'px-2 py-3 text-sm leading-tight',
  bar: 'group h-full px-[3px] text-sm font-semibold select-none',
};

// min-w-0 lets each grid cell shrink below its content, and break-words wraps a
// long single-word label onto a second line instead of overflowing into the
// neighbouring chip on narrow panels (e.g. "Underline" / "Extra Large").
const BASE_BUTTON_CLASSES = 'font-ui rounded-xl transition-colors text-center min-w-0 break-words';
const SELECTED_CLASSES = 'bg-scripture-accent text-scripture-onAccent';
const UNSELECTED_CLASSES = 'bg-scripture-elevated text-scripture-text hover:bg-scripture-border/50';
// Each half is a full-height tap target. The highlight is a smaller pill inside it.
const BAR_CONTAINER_CLASSES = 'flex h-11 rounded-full bg-scripture-elevated';
const BAR_PILL_CLASSES = 'flex h-9 items-center rounded-full px-4 transition-colors';
const BAR_SELECTED_CLASSES = 'bg-scripture-surface text-scripture-text shadow-sm ring-1 ring-scripture-border/50';
const BAR_UNSELECTED_CLASSES = 'text-scripture-muted group-hover:text-scripture-text';

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  columns,
  ariaLabel,
  className = '',
}: SegmentedControlProps<T>) {
  const joined = size === 'bar';
  const rowClasses = joined ? BAR_CONTAINER_CLASSES : 'flex items-center gap-2';
  const containerClasses = columns ? GRID_COLS_CLASSES[columns] : rowClasses;
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={`${containerClasses} ${className}`}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={`${BASE_BUTTON_CLASSES} ${SIZE_CLASSES[size]} ${
              joined ? '' : selected ? SELECTED_CLASSES : UNSELECTED_CLASSES
            }`}
          >
            {joined ? (
              <span className={`${BAR_PILL_CLASSES} ${selected ? BAR_SELECTED_CLASSES : BAR_UNSELECTED_CLASSES}`}>
                {option.label}
              </span>
            ) : (
              option.label
            )}
          </button>
        );
      })}
    </div>
  );
}
