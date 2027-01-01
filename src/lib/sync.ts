/**
 * Sync Module
 *
 * Public API for the sync system. Wraps the sync engine with status management.
 * HTTP is the only sync transport; sign in with email-OTP to enable sync.
 */

import { getPreferences } from './database';
import { isFlagEnabled, FLAG_KEYS } from './feature-flags';
import {
  requestSignInCode as accountRequestCode,
  verifySignInCode as accountVerifyCode,
  signOut as accountSignOut,
  deleteAccount as accountDeleteAccount,
  clearLocalSession as accountClearLocalSession,
  isSyncError,
} from './sync-account';
import { clearSyncWatermarks } from './sqlite-db';
import {
  initSyncEngine,
  stopSyncEngine,
  sync as engineSync,
  configureHttpBackend,
  disableSync as engineDisableSync,
  onSyncEngineStatusChange,
  getSyncEngineStatus,
  type SyncEngineStatus,
  type SyncEngineState,
} from './sync-engine';

// ============================================================================
// Types (kept compatible with existing SyncStatusIndicator)
// ============================================================================

/** Sync state for UI display */
export type SyncState = 'synced' | 'syncing' | 'offline' | 'error' | 'disabled' | 'signed-out' | 'auth-expired';

/** Sync status from the engine, shaped for the UI */
export interface SyncStatus {
  state: SyncState;
  last_sync: string | null;
  pending_changes: number;
  error: string | null;
  connected_devices: string[];
}

// ============================================================================
// State Management
// ============================================================================

let currentSyncStatus: SyncStatus = {
  state: 'disabled',
  last_sync: null,
  pending_changes: 0,
  error: null,
  connected_devices: [],
};

type SyncStatusListener = (status: SyncStatus) => void;
const syncStatusListeners: Set<SyncStatusListener> = new Set();

function mapEngineState(engineState: SyncEngineState): SyncState {
  switch (engineState) {
    case 'idle': return 'synced';
    case 'syncing': return 'syncing';
    case 'disabled': return 'disabled';
    case 'error': return 'error';
    case 'signed-out': return 'signed-out';
    case 'auth-expired': return 'auth-expired';
    default: return 'disabled';
  }
}

function engineStatusToSyncStatus(es: SyncEngineStatus): SyncStatus {
  return {
    state: mapEngineState(es.state),
    last_sync: es.lastSyncTime,
    pending_changes: es.pendingChanges,
    error: es.error,
    connected_devices: es.connectedDevices,
  };
}

function notifySyncStatusChange(status: SyncStatus): void {
  currentSyncStatus = status;
  syncStatusListeners.forEach(listener => {
    try { listener(status); } catch (e) { console.error('[Sync] listener error:', e); }
  });
}

/**
 * Subscribe to sync status changes.
 */
export function onSyncStatusChange(listener: SyncStatusListener): () => void {
  syncStatusListeners.add(listener);
  listener(currentSyncStatus);
  return () => syncStatusListeners.delete(listener);
}

// ============================================================================
// Initialization
// ============================================================================

/**
 * Determine whether sync should run. Dev builds are gated off by default;
 * the `forceSyncEnabled` debug flag overrides this. Release builds always sync.
 */
async function isSyncAllowed(): Promise<{ allowed: boolean; reason?: string }> {
  const isDev = import.meta.env.DEV;

  if (isDev) {
    // `forceSyncEnabled` is an explicit developer override — it wins outright,
    // skipping the remote kill-switch so a global flag can't block local testing.
    try {
      const prefs = await getPreferences();
      if (prefs.debug?.forceSyncEnabled) {
        return { allowed: true, reason: 'force-enabled via debug flag' };
      }
    } catch (err) {
      console.warn('[Sync] Failed to read forceSyncEnabled flag:', err);
    }
    return { allowed: false, reason: 'dev build' };
  }

  // Remote kill-switch: reflect the server `sync-enabled` flag (read straight
  // from the SQLite cache so it works offline and before the store hydrates).
  // The worker is authoritative; this avoids hammering a disabled backend and
  // surfaces the disabled state in the UI.
  if (!(await isFlagEnabled(FLAG_KEYS.syncEnabled))) {
    return { allowed: false, reason: 'disabled by remote flag (sync-enabled)' };
  }

  return { allowed: true };
}

export async function initializeSync(): Promise<void> {
  const gate = await isSyncAllowed();
  if (!gate.allowed) {
    console.log(`[Sync] Disabled for ${gate.reason} — set debug.forceSyncEnabled to override`);
    notifySyncStatusChange({
      state: 'disabled',
      last_sync: null,
      pending_changes: 0,
      error: null,
      connected_devices: [],
    });
    return;
  }

  console.log('[Sync] Initializing sync system...');
  if (gate.reason) console.log(`[Sync] ${gate.reason}`);

  // Bridge engine status changes to our listeners
  onSyncEngineStatusChange(es => {
    notifySyncStatusChange(engineStatusToSyncStatus(es));
  });

  await initSyncEngine();

  console.log('[Sync] Sync system initialized, state:', getSyncEngineStatus().state);
}

/**
 * Shut down the sync system cleanly.
 */
export async function shutdownSync(): Promise<void> {
  await stopSyncEngine();
}

// ============================================================================
// Sync Operations
// ============================================================================

/**
 * Trigger a manual sync.
 */
export async function triggerSync(): Promise<boolean> {
  try {
    await engineSync();
    return true;
  } catch (error) {
    console.error('[Sync] Manual sync failed:', error);
    return false;
  }
}

/**
 * Disable sync entirely.
 */
export async function disableSync(): Promise<void> {
  await engineDisableSync();
}

/**
 * Get the current sync status.
 */
export function getSyncStatus(): SyncStatus {
  return { ...currentSyncStatus };
}

// ============================================================================
// UI Helpers
// ============================================================================

/**
 * What to say before restoring a backup, when that will change other devices.
 * A restore is logged even while sync is off, so a device that has synced
 * before passes it on whenever it syncs again.
 */
export function getRestoreSyncNotice(signedIn: boolean, state: SyncState | undefined, hasHistory: boolean): string | null {
  const removal = 'Anything that isn’t in the backup will be removed from them.';
  if (signedIn && state !== undefined && state !== 'disabled') {
    return `Sync is on, so your other devices will get this backup too. ${removal}`;
  }
  return signedIn || hasHistory
    ? `When this device syncs again, your other devices will get this backup too. ${removal}`
    : null;
}

/**
 * Get human-readable sync status message.
 */
export function getSyncStatusMessage(status: SyncStatus): string {
  switch (status.state) {
    case 'synced':
      if (status.last_sync) {
        const lastSync = new Date(status.last_sync);
        const now = new Date();
        const diffMs = now.getTime() - lastSync.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        if (diffMins < 1) return 'Synced just now';
        if (diffMins < 60) return `Synced ${diffMins}m ago`;
        const diffHours = Math.floor(diffMins / 60);
        if (diffHours < 24) return `Synced ${diffHours}h ago`;
        return `Synced ${Math.floor(diffHours / 24)}d ago`;
      }
      if (status.connected_devices.length > 0) {
        return `Syncing with ${status.connected_devices.length} device${status.connected_devices.length > 1 ? 's' : ''}`;
      }
      return 'Sync enabled';
    case 'syncing':
      return 'Syncing...';
    case 'offline':
      return `Offline (${status.pending_changes} pending)`;
    case 'error':
      return `Sync error: ${status.error || 'Unknown'}`;
    case 'disabled':
      return 'Sync disabled';
    case 'signed-out':
      return 'Sign in to sync across devices';
    case 'auth-expired':
      return 'Session expired — sign in again';
    default:
      return 'Unknown status';
  }
}

// ============================================================================
// Account / Sign-in (HTTP backend only)
// ============================================================================

/**
 * Request an 8-digit sign-in code to be emailed to `email`.
 * Delegates to the Rust auth_request command.
 */
export async function requestSignInCode(email: string): Promise<void> {
  await accountRequestCode(email);
}

/**
 * Verify the emailed code. On success, wires up the HttpStorageBackend and
 * starts syncing. Returns the account ID.
 */
export async function signInWithCode(email: string, code: string): Promise<string> {
  const { accountId } = await accountVerifyCode(email, code);
  await configureHttpBackend();
  return accountId;
}

/**
 * Sign out: disable sync locally first, then revoke the server session.
 * Order matters — revoking the token before stopping the engine would let an
 * in-flight sync hit a 401 and flip the UI to 'auth-expired' instead of the
 * clean signed-out state.
 */
export async function signOut(): Promise<void> {
  await engineDisableSync();
  await accountSignOut();
}

/**
 * Permanently delete the account and all server-side data, then sign out.
 * Non-destructive locally — the user's study data on this device is kept.
 *
 * Order: disable the engine first (so no in-flight sync hits the deleted
 * account), then the authenticated `DELETE /account` (Rust drops the local
 * token on success), then clear stale pull watermarks so a later re-sign-in
 * bootstraps cleanly. Throws a SyncError if the server delete fails (the token
 * is preserved for a retry); callers map the error for the UI.
 */
export async function deleteAccount(): Promise<void> {
  await engineDisableSync();
  try {
    await accountDeleteAccount();
  } catch (e) {
    // A 401 means the session is invalid (expired/revoked/swept) — the server
    // rejected the delete, so the account may still exist. Drop the dead local
    // token here (token lifecycle belongs in this layer, not the UI), then
    // rethrow so the caller can tell the user the deletion didn't complete.
    if (isSyncError(e) && e.statusCode === 401) {
      await accountClearLocalSession();
    }
    throw e;
  }
  await clearSyncWatermarks();
}

// ============================================================================
// Deprecated — kept for backward compatibility, now no-ops
// ============================================================================

export function getPendingConflicts(): never[] {
  return [];
}

export function markPendingSync(): void {
  // No-op: changes are tracked automatically via change_log
}

export function clearPendingSync(): void {
  // No-op
}

export function decrementPendingSync(): void {
  // No-op
}
