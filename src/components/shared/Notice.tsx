/**
 * Notice
 *
 * A message inside a page: how something went, or a warning before it happens.
 */

import type { ReactNode } from 'react';
import { CheckCircleIcon, WarningCircleIcon, WarningIcon, type Icon } from '@phosphor-icons/react';

type NoticeTone = 'success' | 'warning' | 'error';

const TONES: Record<NoticeTone, { icon: Icon; classes: string }> = {
  success: { icon: CheckCircleIcon, classes: 'bg-scripture-successBg text-scripture-successText' },
  warning: { icon: WarningIcon, classes: 'bg-scripture-warningBg text-scripture-warningText' },
  error: { icon: WarningCircleIcon, classes: 'bg-scripture-errorBg text-scripture-errorText' },
};

export function Notice({ tone, children, className = '' }: { tone: NoticeTone; children: ReactNode; className?: string }) {
  const { icon: Glyph, classes } = TONES[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-2 rounded-xl p-3 text-sm ${classes} ${className}`}>
      <Glyph size={20} className="flex-shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
