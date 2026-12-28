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
  /** Chip size. Defaults to `md`. `bar` matches the outlined buttons in the top bar. */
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
  sm: 'px-2 py-1 text-xs leading-tight',
  md: 'px-2 py-2 text-sm leading-tight',
  bar: 'px-3 py-2 text-sm font-semibold border touch-target select-none',
};

// min-w-0 lets each grid cell shrink below its content, and break-words wraps a
// long single-word label onto a second line instead of overflowing into the
// neighbouring chip on narrow panels (e.g. "Underline" / "Extra Large").
const BASE_BUTTON_CLASSES = 'font-ui rounded-lg transition-colors text-center min-w-0 break-words';
const SELECTED_CLASSES = 'bg-scripture-accent text-scripture-bg';
const UNSELECTED_CLASSES = 'bg-scripture-elevated text-scripture-text hover:bg-scripture-border/50';
const BAR_SELECTED_CLASSES = 'border-scripture-accent bg-scripture-accent text-scripture-bg';
const BAR_UNSELECTED_CLASSES =
  'border-scripture-border/30 text-scripture-text hover:bg-scripture-elevated hover:border-scripture-border/50';

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  columns,
  ariaLabel,
  className = '',
}: SegmentedControlProps<T>) {
  const containerClasses = columns ? GRID_COLS_CLASSES[columns] : 'flex items-center gap-2';
  const selectedClasses = size === 'bar' ? BAR_SELECTED_CLASSES : SELECTED_CLASSES;
  const unselectedClasses = size === 'bar' ? BAR_UNSELECTED_CLASSES : UNSELECTED_CLASSES;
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
              selected ? selectedClasses : unselectedClasses
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
