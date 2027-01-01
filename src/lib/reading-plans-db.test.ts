import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReadingPlan, ReadingPlanChapter, ReadingPlanDay } from '@/types';
import { createFakeStore, tableRows } from './__test__/fake-sqlite';
import type { FakeStore } from './__test__/fake-sqlite';

/**
 * Reading plan persistence against a stateful fake driver: two-device sync,
 * export/import, reset, and cascade delete. No real SQLite runs under Vitest.
 */

const fake = await vi.hoisted(async () => {
  const { createFakeSqlite, createFakeStore } = await import('./__test__/fake-sqlite');
  return createFakeSqlite(createFakeStore('unused'));
});

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn().mockResolvedValue(null),
}));

vi.mock('@tauri-apps/plugin-sql', () => ({
  default: { load: vi.fn(async () => fake.open()) },
}));

interface Device {
  store: FakeStore;
  db: typeof import('./database');
  sqlite: typeof import('./sqlite-db');
}

/** Loads fresh database modules bound to a new store, as a separate device would have. */
async function openDevice(deviceId: string, store = createFakeStore(deviceId)): Promise<Device> {
  fake.current = store;
  vi.resetModules();
  const db = await import('./database');
  const sqlite = await import('./sqlite-db');
  await sqlite.getSqliteDb();
  // database.ts imports sqlite-db on first use; do that before the next device resets the modules.
  await db.getSyncDiagnostics();
  return { store, db, sqlite };
}

async function deliver(from: Device, to: Device): Promise<void> {
  for (const change of await from.sqlite.getUnflushedChanges()) {
    await to.sqlite.applyRemoteChange(
      change.table_name, change.op as 'upsert' | 'delete', change.row_id,
      change.data, change.updated_at, change.device_id, true
    );
  }
}

const at = new Date('2026-11-13T09:00:00.000Z');

const plan = (id: string): ReadingPlan => ({
  id,
  scope: { kind: 'book', bookId: 'John' },
  days: 21,
  startDate: '2026-11-13',
  scheduleVersion: 1,
  createdAt: at,
  updatedAt: at,
});

const dayRow = (planId: string, day: number): ReadingPlanDay => ({
  id: `${planId}:${day}`,
  planId,
  day,
  completedAt: at,
  updatedAt: at,
});

const chapterRow = (planId: string, chapter: number): ReadingPlanChapter => ({
  id: `${planId}:John:${chapter}`,
  planId,
  bookId: 'John',
  chapter,
  completedAt: at,
  updatedAt: at,
});

const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort();

beforeEach(() => {
  vi.stubGlobal('window', { ...globalThis.window, dispatchEvent: vi.fn() });
});

describe('reading plan sync', () => {
  it('keeps both day rows when two devices complete different days of one plan', async () => {
    const a = await openDevice('device-a');
    const b = await openDevice('device-b');

    await a.db.saveReadingPlan(plan('p'));
    await deliver(a, b);
    await a.db.saveReadingPlanDay(dayRow('p', 1));
    await b.db.saveReadingPlanDay(dayRow('p', 2));

    await deliver(a, b);
    await deliver(b, a);

    expect(ids(await a.db.getAllReadingPlanDays())).toEqual(['p:1', 'p:2']);
    expect(ids(await b.db.getAllReadingPlanDays())).toEqual(['p:1', 'p:2']);
    expect(ids(await a.db.getAllReadingPlans())).toEqual(['p']);
    expect(ids(await b.db.getAllReadingPlans())).toEqual(['p']);
  });

  it('converges on one row when both devices complete the same day', async () => {
    const a = await openDevice('device-a');
    const b = await openDevice('device-b');

    await a.db.saveReadingPlanDay(dayRow('p', 1));
    await b.db.saveReadingPlanDay(dayRow('p', 1));
    await deliver(a, b);
    await deliver(b, a);

    expect(ids(await a.db.getAllReadingPlanDays())).toEqual(['p:1']);
    expect(ids(await b.db.getAllReadingPlanDays())).toEqual(['p:1']);
  });

  it('completes a day on both devices when each ticked part of it offline', async () => {
    const a = await openDevice('device-a');
    const b = await openDevice('device-b');
    const weekly = { ...plan('p'), days: 10 }; // Day 1 is John 1-2.

    await a.db.saveReadingPlan(weekly);
    await deliver(a, b);
    await a.db.saveReadingPlanChapter(chapterRow('p', 1));
    await b.db.saveReadingPlanChapter(chapterRow('p', 2));
    await deliver(a, b);
    await deliver(b, a);

    const { generateSchedule, withFinishedDays } = await import('./readingPlans');
    expect(generateSchedule(weekly.scope, 10)[0].chapters.map((c) => c.chapter)).toEqual([1, 2]);
    for (const { db } of [a, b]) {
      const rows = await db.getAllReadingPlanChapters();
      expect(ids(rows)).toEqual(['p:John:1', 'p:John:2']);
      const days = withFinishedDays(await db.getAllReadingPlans(), await db.getAllReadingPlanDays(), rows);
      expect(ids(days)).toEqual(['p:1']);
    }
  });

  it('propagates unticking a chapter', async () => {
    const a = await openDevice('device-a');
    const b = await openDevice('device-b');
    await a.db.saveReadingPlanChapter(chapterRow('p', 1));
    await deliver(a, b);
    await a.db.deleteReadingPlanChapter('p:John:1');
    await deliver(a, b);
    expect(await b.db.getAllReadingPlanChapters()).toEqual([]);
  });

  it('propagates unmarking a day', async () => {
    const a = await openDevice('device-a');
    const b = await openDevice('device-b');

    await a.db.saveReadingPlanDay(dayRow('p', 1));
    await deliver(a, b);
    await a.db.deleteReadingPlanDay('p:1');
    await deliver(a, b);

    expect(await b.db.getAllReadingPlanDays()).toEqual([]);
  });
});

describe('reading plan export and import', () => {
  it('imports an exported plan and its days into an empty database', async () => {
    const source = await openDevice('device-a');
    await source.db.saveReadingPlan(plan('p'));
    await source.db.saveReadingPlanDay(dayRow('p', 1));
    await source.db.saveReadingPlanDay(dayRow('p', 2));
    await source.db.saveReadingPlanChapter(chapterRow('p', 3));
    const exported = await source.db.exportAllData();

    const target = await openDevice('device-b');
    expect(await target.db.getAllReadingPlans()).toEqual([]);
    await target.db.replaceAllData(exported);

    expect(await target.db.getAllReadingPlans()).toEqual(JSON.parse(JSON.stringify([plan('p')])));
    expect(await target.db.getAllReadingPlanChapters()).toEqual(JSON.parse(JSON.stringify([chapterRow('p', 3)])));
    expect(await target.db.getAllReadingPlanDays()).toEqual(
      JSON.parse(JSON.stringify([dayRow('p', 1), dayRow('p', 2)]))
    );
  });
});

describe('replacing all data, as restoring a backup does', () => {
  it('leaves the other device with the same rows: restored, reverted and removed', async () => {
    const a = await openDevice('device-a');
    const b = await openDevice('device-b');
    await a.db.saveReadingPlan(plan('kept'));
    await a.db.saveReadingPlan(plan('lost'));
    await a.db.saveReadingPlanChapter(chapterRow('kept', 1));
    const backup = await a.db.exportAllData();

    await a.db.saveReadingPlan({ ...plan('kept'), days: 99 });
    await a.db.deleteReadingPlan('lost');
    await a.db.saveReadingPlan(plan('newer'));
    await a.db.saveReadingPlanDay(dayRow('newer', 1));
    await deliver(a, b);
    expect(ids(await b.db.getAllReadingPlans())).toEqual(['kept', 'newer']);
    await a.sqlite.markChangesFlushed(a.store.changeLog.length);

    await a.db.replaceAllData(backup);
    await deliver(a, b);

    for (const { db } of [a, b]) {
      const plans = await db.getAllReadingPlans();
      expect(plans.map((p) => `${p.id} ${p.days}`).sort()).toEqual(['kept 21', 'lost 21']);
      expect(await db.getAllReadingPlanDays()).toEqual([]);
      expect(ids(await db.getAllReadingPlanChapters())).toEqual(['kept:John:1']);
    }
  });

  it('logs every synced table and the preferences, and never deletes those', async () => {
    const device = await openDevice('device-a');
    const { SNAPSHOT_TABLE_KEYS, camelToSnakeTable } = await import('./table-registry');
    const row = { id: 'x', createdAt: at, updatedAt: at, variants: [] };
    const full = Object.fromEntries(SNAPSHOT_TABLE_KEYS.map((key) => [key, [row]]));
    const logged = () => device.store.changeLog.filter((c) => c.flushed === 0).map((c) => `${c.op} ${c.table_name}`).sort();
    const tables = SNAPSHOT_TABLE_KEYS.map(camelToSnakeTable);

    await device.db.replaceAllData({ ...full, preferences: { id: 'main' } } as never);
    expect(logged()).toEqual([...tables, 'preferences'].map((t) => `upsert ${t}`).sort());

    await device.sqlite.markChangesFlushed(device.store.changeLog.length);
    const empty = Object.fromEntries(SNAPSHOT_TABLE_KEYS.map((key) => [key, []]));
    await device.db.replaceAllData({ ...empty, preferences: null } as never);
    expect(logged()).toEqual(tables.map((t) => `delete ${t}`).sort());
  });

  it('does not let an edit made elsewhere before the restore bring a removed row back', async () => {
    const a = await openDevice('device-a');
    const b = await openDevice('device-b');
    const backup = await a.db.exportAllData();
    await a.db.saveReadingPlan(plan('p'));
    await deliver(a, b);
    await b.db.saveReadingPlan({ ...plan('p'), days: 5 });
    await new Promise((resolve) => setTimeout(resolve, 5));

    await a.db.replaceAllData(backup);
    await deliver(b, a);
    await deliver(a, b);

    for (const { db } of [a, b]) expect(await db.getAllReadingPlans()).toEqual([]);
  });

  it('accepts a restored row from a snapshot, which carries its old date, after deleting it here', async () => {
    const device = await openDevice('device-a');
    await device.db.saveReadingPlan(plan('p'));
    await device.db.deleteReadingPlan('p');
    const apply = (fromJournal: boolean) => device.sqlite.applyRemoteChange(
      'reading_plans', 'upsert', 'p', JSON.stringify(plan('p')), at.toISOString(), 'device-b', fromJournal
    );

    expect(await apply(true)).toBe(false);
    expect(await apply(false)).toBe(true);
    expect(ids(await device.db.getAllReadingPlans())).toEqual(['p']);
  });

  it('knows a device has synced once it has sent or received changes', async () => {
    const device = await openDevice('device-a');
    expect(await device.db.hasSyncHistory()).toBe(false);
    await device.sqlite.setSyncConfig('device_created_at', at.toISOString());
    expect(await device.db.hasSyncHistory()).toBe(true);
  });

  it('restores when an optional table in the backup is not a list', async () => {
    const device = await openDevice('device-a');
    const data = await device.db.exportAllData();
    await expect(device.db.replaceAllData(data, { ...data, entityNotes: {} })).resolves.toBeUndefined();
  });

  it('still removes rows elsewhere when a failed attempt is tried again', async () => {
    const a = await openDevice('device-a');
    const b = await openDevice('device-b');
    const backup = await a.db.exportAllData();
    await a.db.saveReadingPlan(plan('newer'));
    await deliver(a, b);

    await expect(a.db.replaceAllData({ ...backup, notes: null } as never)).rejects.toThrow();
    await a.db.replaceAllData(backup);
    await deliver(a, b);

    expect(await b.db.getAllReadingPlans()).toEqual([]);
  });

  it('leaves a row alone elsewhere when it is in the backup but could not be read', async () => {
    const a = await openDevice('device-a');
    const b = await openDevice('device-b');
    await a.db.saveReadingPlan(plan('unreadable'));
    await deliver(a, b);
    const source = await a.db.exportAllData();

    await a.db.replaceAllData({ ...source, readingPlans: [] }, source);
    await deliver(a, b);

    expect(ids(await b.db.getAllReadingPlans())).toEqual(['unreadable']);
  });

  it('logs nothing when the import fails, so other devices keep their data', async () => {
    const device = await openDevice('device-a');
    await device.db.saveReadingPlan(plan('p'));
    const before = device.store.changeLog.length;
    expect(before).toBe(1);
    const broken = { ...(await device.db.exportAllData()), notes: null };

    await expect(device.db.replaceAllData(broken as never)).rejects.toThrow();

    expect(device.store.changeLog).toHaveLength(before);
  });
});

describe('clear database', () => {
  it('empties both reading plan tables', async () => {
    const device = await openDevice('device-a');
    await device.db.saveReadingPlan(plan('p'));
    await device.db.saveReadingPlanDay(dayRow('p', 1));
    expect(tableRows(device.store, 'reading_plans').size).toBe(1);

    await device.db.clearDatabase();

    expect(await device.db.getAllReadingPlans()).toEqual([]);
    expect(await device.db.getAllReadingPlanDays()).toEqual([]);
  });
});

describe('deleteReadingPlan', () => {
  it('deletes the plan and its day rows, logging each, and leaves other plans alone', async () => {
    const device = await openDevice('device-a');
    await device.db.saveReadingPlan(plan('p'));
    await device.db.saveReadingPlan(plan('q'));
    await device.db.saveReadingPlanDay(dayRow('p', 1));
    await device.db.saveReadingPlanDay(dayRow('p', 2));
    await device.db.saveReadingPlanDay(dayRow('q', 1));
    await device.db.saveReadingPlanChapter(chapterRow('p', 3));
    await device.db.saveReadingPlanChapter(chapterRow('q', 2));
    const before = (await device.sqlite.getUnflushedChanges()).length;

    await device.db.deleteReadingPlan('p');

    expect(ids(await device.db.getAllReadingPlans())).toEqual(['q']);
    expect(ids(await device.db.getAllReadingPlanDays())).toEqual(['q:1']);
    expect(ids(await device.db.getAllReadingPlanChapters())).toEqual(['q:John:2']);
    const deletes = (await device.sqlite.getUnflushedChanges())
      .slice(before)
      .map((c) => `${c.table_name}:${c.op}:${c.row_id}`);
    expect(deletes.sort()).toEqual([
      'reading_plan_chapters:delete:p:John:3',
      'reading_plan_days:delete:p:1',
      'reading_plan_days:delete:p:2',
      'reading_plans:delete:p',
    ]);
  });
});
