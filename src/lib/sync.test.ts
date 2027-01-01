import { describe, it, expect } from 'vitest';
import { getRestoreSyncNotice, getSyncStatusMessage } from './sync';
import { makeSyncStatus } from './__test__/factories';

describe('getSyncStatusMessage', () => {
  it('returns "Synced just now" for recent sync (<1 min)', () => {
    const status = makeSyncStatus({ last_sync: new Date().toISOString() });
    expect(getSyncStatusMessage(status)).toBe('Synced just now');
  });

  it('returns "Synced Xm ago" for minutes', () => {
    const fiveMinAgo = new Date(Date.now() - 5 * 60_000).toISOString();
    const status = makeSyncStatus({ last_sync: fiveMinAgo });
    expect(getSyncStatusMessage(status)).toMatch(/^Synced \d+m ago$/);
  });

  it('returns "Synced Xh ago" for hours', () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60_000).toISOString();
    const status = makeSyncStatus({ last_sync: twoHoursAgo });
    expect(getSyncStatusMessage(status)).toMatch(/^Synced \d+h ago$/);
  });

  it('returns "Synced Xd ago" for days', () => {
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60_000).toISOString();
    const status = makeSyncStatus({ last_sync: threeDaysAgo });
    expect(getSyncStatusMessage(status)).toMatch(/^Synced \d+d ago$/);
  });

  it('returns device count when synced with devices but no last_sync', () => {
    const status = makeSyncStatus({ connected_devices: ['device-a', 'device-b'] });
    expect(getSyncStatusMessage(status)).toBe('Syncing with 2 devices');
  });

  it('returns singular device text for one device', () => {
    const status = makeSyncStatus({ connected_devices: ['device-a'] });
    expect(getSyncStatusMessage(status)).toBe('Syncing with 1 device');
  });

  it('returns "Sync enabled" for synced state with no last_sync and no devices', () => {
    const status = makeSyncStatus();
    expect(getSyncStatusMessage(status)).toBe('Sync enabled');
  });

  it('returns "Syncing..." for syncing state', () => {
    const status = makeSyncStatus({ state: 'syncing' });
    expect(getSyncStatusMessage(status)).toBe('Syncing...');
  });

  it('returns "Offline (N pending)" for offline state', () => {
    const status = makeSyncStatus({ state: 'offline', pending_changes: 5 });
    expect(getSyncStatusMessage(status)).toBe('Offline (5 pending)');
  });

  it('returns error message for error state', () => {
    const status = makeSyncStatus({ state: 'error', error: 'Disk full' });
    expect(getSyncStatusMessage(status)).toBe('Sync error: Disk full');
  });

  it('returns "Unknown" for error state with no error', () => {
    const status = makeSyncStatus({ state: 'error', error: null });
    expect(getSyncStatusMessage(status)).toBe('Sync error: Unknown');
  });

  it('returns "Sync disabled" for disabled state', () => {
    const status = makeSyncStatus({ state: 'disabled' });
    expect(getSyncStatusMessage(status)).toBe('Sync disabled');
  });
});

describe('getRestoreSyncNotice', () => {
  it.each([
    ['signed in', true, 'synced', true, /^Sync is on/],
    ['signed in with a sync error', true, 'error', true, /^Sync is on/],
    ['signed in with sync turned off', true, 'disabled', false, /^When this device syncs again/],
    ['session expired', false, 'auth-expired', true, /^When this device syncs again/],
    ['signed out after syncing', false, 'signed-out', true, /^When this device syncs again/],
  ] as const)('warns about other devices when %s', (_label, signedIn, state, hasHistory, expected) => {
    const notice = getRestoreSyncNotice(signedIn, state, hasHistory);
    expect(notice).toMatch(expected);
    expect(notice).toContain('will be removed from them');
  });

  it('says nothing on a device that has never synced', () => {
    expect(getRestoreSyncNotice(false, 'signed-out', false)).toBeNull();
  });
});
