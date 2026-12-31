/**
 * SyncStatusIcon
 *
 * The icon for a sync state, in that state's color.
 */

import {
  ArrowsClockwiseIcon,
  CloudCheckIcon,
  CloudSlashIcon,
  CloudWarningIcon,
  SignInIcon,
  type Icon,
} from '@phosphor-icons/react';
import type { SyncStatus } from '@/lib/sync';
import { getStatusColorClass } from '@/hooks/useSyncStatus';

const STATE_ICONS: Record<SyncStatus['state'], Icon> = {
  synced: CloudCheckIcon,
  syncing: ArrowsClockwiseIcon,
  offline: CloudSlashIcon,
  error: CloudWarningIcon,
  disabled: CloudSlashIcon,
  'signed-out': SignInIcon,
  'auth-expired': CloudWarningIcon,
};

export function SyncStatusIcon({ state }: { state: SyncStatus['state'] }) {
  const Glyph = STATE_ICONS[state];
  return (
    <Glyph
      size={20}
      className={`flex-shrink-0 ${getStatusColorClass(state)} ${state === 'syncing' ? 'animate-spin' : ''}`}
      aria-hidden
    />
  );
}
