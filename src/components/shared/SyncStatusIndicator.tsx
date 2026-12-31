/**
 * Sync Status Indicator Component
 *
 * Displays cross-device sync status: current state, connected devices, and a
 * manual sync trigger. Compact mode renders an icon for the toolbar that opens
 * a details popover (anchored under the bar, matching the other toolbar panels).
 */

import { XIcon } from '@phosphor-icons/react';
import { useState, useRef, type RefObject } from 'react';
import {
  type SyncStatus,
  getSyncStatusMessage,
} from '@/lib/sync';
import { useSyncStatus, getStatusColorClass } from '@/hooks/useSyncStatus';
import { usePanelStore } from '@/stores/panelStore';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { SyncStatusIcon } from './SyncStatusIcon';
import { ToolbarPopover } from './ToolbarPopover';

interface SyncStatusIndicatorProps {
  /** Show in compact mode (icon only) */
  compact?: boolean;
  /** Custom class name */
  className?: string;
}


/**
 * Sync status indicator for the UI.
 * Renders nothing if sync is disabled.
 */
export function SyncStatusIndicator({
  compact = false,
  className = '',
}: SyncStatusIndicatorProps) {
  const { status, isSyncing, handleSync } = useSyncStatus();
  const [showDetails, setShowDetails] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Don't render if sync is disabled or no status
  if (!status || status.state === 'disabled') {
    return null;
  }

  const canSyncNow = canManuallySync(status.state);

  if (compact) {
    return (
      <>
        <button
          ref={buttonRef}
          onClick={() => setShowDetails(!showDetails)}
          className={`
            relative transition-colors
            ${getStatusColorClass(status.state)}
            ${className}
          `}
          title={getSyncStatusMessage(status)}
          aria-label="Sync status"
          aria-haspopup="dialog"
          aria-expanded={showDetails}
        >
          <SyncStatusIcon state={status.state} />
        </button>
        {showDetails && (
          <SyncDetailsPanel
            status={status}
            onClose={() => setShowDetails(false)}
            onSync={handleSync}
            isSyncing={isSyncing}
            triggerRef={buttonRef}
          />
        )}
      </>
    );
  }

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="flex items-center gap-1.5">
        <SyncStatusIcon state={status.state} />
        <span className="text-sm text-scripture-muted">
          {getSyncStatusMessage(status)}
        </span>
      </div>

      {status.state !== 'syncing' && canSyncNow && (
        <Button variant="secondary"
          onClick={handleSync}
          disabled={isSyncing}
          aria-label="Sync now"
        >
          Sync Now
        </Button>
      )}

      {showDetails && (
        <SyncDetailsPanel
          status={status}
          onClose={() => setShowDetails(false)}
          onSync={handleSync}
          isSyncing={isSyncing}
          triggerRef={buttonRef}
        />
      )}
    </div>
  );
}

interface SyncDetailsPanelProps {
  status: SyncStatus;
  onClose: () => void;
  onSync: () => void;
  isSyncing: boolean;
  /** Toolbar button this popover anchors under (desktop). */
  triggerRef: RefObject<HTMLElement | null>;
}

export function SyncDetailsPanel({
  status,
  onClose,
  onSync,
  isSyncing,
  triggerRef,
}: SyncDetailsPanelProps) {
  return (
    <ToolbarPopover
      triggerRef={triggerRef}
      alignment="right"
      width={352}
      label="Sync status"
      onClose={onClose}
      panelClassName="max-h-[80vh] overflow-y-auto custom-scrollbar"
    >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-scripture-border/30">
          <h2 className="text-lg font-semibold text-scripture-text">Sync</h2>
          <IconButton icon={XIcon} label="Close" onClick={onClose} className="-mr-2" />
        </div>

        <div className="p-4">
        {/* Status */}
        <div className="mb-4">
          <div className="flex items-center gap-2">
            <SyncStatusIcon state={status.state} />
            <span className="text-scripture-text font-medium">
              {getSyncStatusMessage(status)}
            </span>
          </div>
          {status.error && (
            <p className="mt-2 text-sm text-scripture-error">{status.error}</p>
          )}
        </div>

        {/* Connected devices */}
        {status.connected_devices.length > 0 && (
          <div className="mb-4">
            <h3 className="text-sm font-medium text-scripture-text mb-2">Connected Devices</h3>
            <div className="space-y-1">
              {status.connected_devices.map((device, i) => (
                <div key={i} className="text-sm text-scripture-muted flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-scripture-success" />
                  {device}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pending changes */}
        {status.pending_changes > 0 && (
          <div className="mb-4 p-3 rounded bg-scripture-warning/10 border border-scripture-warning/20">
            <p className="text-sm text-scripture-warning">
              {status.pending_changes} change{status.pending_changes !== 1 ? 's' : ''} pending sync
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-2">
          <Button variant="secondary"
            onClick={onClose}
          >
            Close
          </Button>
          {(status.state === 'signed-out' || status.state === 'auth-expired') && (
            <Button
              onClick={() => {
                usePanelStore.getState().openPanel('settings', { settingsInitialTab: 'data' });
                onClose();
              }}
            >
              Sign in
            </Button>
          )}
          {canManuallySync(status.state) && (
            <Button
              onClick={onSync}
              disabled={isSyncing}
            >
              {isSyncing ? 'Syncing...' : 'Sync Now'}
            </Button>
          )}
        </div>
        </div>
    </ToolbarPopover>
  );
}

/** States where a manual "Sync Now" makes sense (no account problem). */
function canManuallySync(state: SyncStatus['state']): boolean {
  return state !== 'signed-out' && state !== 'auth-expired';
}

export default SyncStatusIndicator;
