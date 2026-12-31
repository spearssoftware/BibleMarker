/**
 * IconButton
 *
 * A button that is only an icon: a 44-point tap target around a 20-pixel glyph
 * from the app's one icon set (Phosphor). `label` is what it is called.
 */

import type { ButtonHTMLAttributes } from 'react';
import type { Icon, IconWeight } from '@phosphor-icons/react';

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: Icon;
  label: string;
  tone?: 'default' | 'accent' | 'danger';
  weight?: IconWeight;
}

const TONE_CLASSES = {
  default: 'text-scripture-muted hover:text-scripture-text',
  accent: 'text-scripture-accent',
  danger: 'text-scripture-error',
} as const;

export function IconButton({ icon: Glyph, label, tone = 'default', weight, className = '', ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full transition-colors
                  hover:bg-scripture-elevated disabled:opacity-40 disabled:pointer-events-none
                  ${TONE_CLASSES[tone]} ${className}`}
      {...props}
    >
      <Glyph size={20} weight={weight} aria-hidden />
    </button>
  );
}
