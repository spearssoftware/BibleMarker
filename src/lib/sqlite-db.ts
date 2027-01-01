/**
 * SQLite Database Layer for Tauri
 *
 * Database is always stored locally in the app data directory.
 * Sync is handled separately via journal files in a cloud-synced folder.
 */

import Database from '@tauri-apps/plugin-sql';
import { invoke } from '@tauri-apps/api/core';
import type {
  Annotation,
  SectionHeading,
  ChapterTitle,
  Note,
} from '@/types';
import type { MarkingPreset } from '@/types';
import type { Study } from '@/types';
import type { MultiTranslationView } from '@/types';
import type { ObservationList } from '@/types';
import type { TimeExpression } from '@/types';
import type { Place } from '@/types';
import type { Person } from '@/types';
import type { Conclusion } from '@/types';
import type { InterpretationEntry } from '@/types';
import type { ApplicationEntry } from '@/types';
import type { EntityNote } from '@/types';
import type { KeywordExclusion } from '@/types';
import type { ReadingPlan, ReadingPlanChapter, ReadingPlanDay } from '@/types';
import type { UserPreferences } from '@/types';
import {
  VALID_TABLE_NAMES,
  SYNCED_TABLES,
  STUDY_COLUMN_DATA_TABLES,
  STUDY_SCOPED_COLUMN_TABLES,
  CLEARED_TABLES,
  CAUGHT_UP_TABLES_CONFIG_KEY,
  TABLES_SYNCED_BEFORE_V12,
} from './table-registry';

// Re-exported so existing importers (sync-engine, snapshot-coverage.test) keep
// their `from './sqlite-db'` path. The single source of truth is table-registry.
export { SYNCED_TABLES };

// ============================================================================
// Database Connection
// ============================================================================

let sqliteDb: Database | null = null;
let dbInitPromise: Promise<Database> | null = null;
let cachedDeviceId: string | null = null;

/**
 * Get or initialize the SQLite database connection.
 * Uses a promise singleton so concurrent callers all wait for the same init,
 * guaranteeing initializeSchema (and cachedDeviceId) is set before returning.
 */
export async function getSqliteDb(): Promise<Database> {
  if (!dbInitPromise) {
    dbInitPromise = initSqliteDb();
  }
  return dbInitPromise;
}

async function initSqliteDb(): Promise<Database> {
  // Always use local storage — sync is handled by journal files
  const dbPath = 'sqlite:biblemarker.db';
  console.log('[SQLite] Using local database');

  // Connect to SQLite database
  sqliteDb = await Database.load(dbPath);

  // Run integrity check — if corrupt (e.g. from bad iCloud migration), wipe and start fresh
  const isHealthy = await checkDatabaseIntegrity(sqliteDb);
  if (!isHealthy) {
    console.warn('[SQLite] Corrupt database detected, deleting and starting fresh');
    await sqliteDb.close();
    sqliteDb = null;
    // Delete the corrupt database files via Rust command
    try {
      await invoke('delete_local_database');
      console.log('[SQLite] Corrupt database files deleted');
    } catch (e) {
      console.error('[SQLite] Failed to delete corrupt database:', e);
    }
    // Re-open — the SQL plugin will create a fresh empty database
    sqliteDb = await Database.load(dbPath);
  }

  // Initialize schema (sets cachedDeviceId via initDeviceId)
  await initializeSchema(sqliteDb);

  return sqliteDb;
}

/**
 * Run a quick integrity check on the database.
 * Returns true if healthy, false if corrupt.
 */
async function checkDatabaseIntegrity(db: Database): Promise<boolean> {
  try {
    const result = await db.select<{ integrity_check: string }[]>(
      'PRAGMA integrity_check(1)'
    );
    const status = result[0]?.integrity_check ?? 'unknown';
    if (status !== 'ok') {
      console.error('[SQLite] DATABASE INTEGRITY CHECK FAILED:', status);
      return false;
    }
    return true;
  } catch (error) {
    console.error('[SQLite] Integrity check error:', error);
    return false;
  }
}

/**
 * Close the database connection
 */
export async function closeSqliteDb(): Promise<void> {
  if (sqliteDb) {
    await sqliteDb.close();
    sqliteDb = null;
  }
}

// ============================================================================
// Schema Initialization
// ============================================================================

const SCHEMA_VERSION = 13;

const READING_PLANS_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS reading_plans (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `;

const READING_PLAN_DAYS_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS reading_plan_days (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `;

const READING_PLAN_CHAPTERS_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS reading_plan_chapters (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `;

/**
 * Safety net: ensure all expected tables exist.
 * Handles edge cases where schema version was bumped but table creation failed or was skipped.
 */
async function ensureTablesExist(db: Database): Promise<void> {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS keyword_exclusions (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS entity_notes (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      study_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);
  await db.execute(READING_PLANS_TABLE_SQL);
  await db.execute(READING_PLAN_DAYS_TABLE_SQL);
  await db.execute(READING_PLAN_CHAPTERS_TABLE_SQL);
  // Auto-backup metadata tables (v2). Some DBs are missing these — the v2
  // migration only runs when upgrading from < 2 — which silently broke all
  // auto-backup metadata persistence (files were written to disk but never
  // listed/restorable). Recreating them here lets those DBs self-heal.
  await db.execute(`
    CREATE TABLE IF NOT EXISTS backup_files (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      filepath TEXT,
      timestamp TEXT NOT NULL,
      size INTEGER NOT NULL DEFAULT 0
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_backup_files_timestamp ON backup_files(timestamp)`);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS backup_data (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL
    )
  `);
}

async function initializeSchema(db: Database): Promise<void> {
  // Create schema version table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS schema_version (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      version INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  // Check current version
  const result = await db.select<{ version: number }[]>(
    'SELECT version FROM schema_version WHERE id = 1'
  );
  const currentVersion = result[0]?.version ?? 0;

  if (currentVersion < SCHEMA_VERSION) {
    await migrateSchema(db, currentVersion, SCHEMA_VERSION);
  }

  // Safety net: ensure tables exist even if version was bumped without creating them
  await ensureTablesExist(db);

  // Load or generate device ID from sync_config (local SQLite, not iCloud-synced localStorage)
  await initDeviceId(db);
}

/**
 * Load or generate a device-unique ID stored in sync_config.
 * localStorage is NOT safe for this because iCloud syncs WebKit localStorage across devices.
 */
async function initDeviceId(db: Database): Promise<void> {
  try {
    const rows = await db.select<{ value: string }[]>(
      `SELECT value FROM sync_config WHERE key = 'device_id'`
    );
    if (rows.length > 0 && rows[0].value) {
      cachedDeviceId = rows[0].value;
      console.log('[SQLite] Device ID loaded from DB:', cachedDeviceId.substring(0, 8));
      return;
    }
  } catch {
    // sync_config table may not exist yet on very old schemas
  }

  // Generate a new unique device ID
  cachedDeviceId = crypto.randomUUID();
  console.log('[SQLite] Generated new device ID:', cachedDeviceId.substring(0, 8));
  try {
    await db.execute(
      `INSERT OR REPLACE INTO sync_config (key, value) VALUES ('device_id', ?)`,
      [cachedDeviceId]
    );
  } catch (e) {
    console.error('[SQLite] Failed to persist device ID:', e);
  }
}

async function addStudyIdColumnIfMissing(db: Database, tableName: string): Promise<void> {
  const tableInfo = await db.select<{ name: string }[]>(
    `PRAGMA table_info(${tableName})`
  );
  const hasStudyId = tableInfo.some((col) => col.name === 'study_id');
  if (!hasStudyId) {
    await db.execute(`ALTER TABLE ${tableName} ADD COLUMN study_id TEXT`);
    const indexMap: Record<string, string> = {
      section_headings: 'idx_section_headings_study',
      chapter_titles: 'idx_chapter_titles_study',
      applications: 'idx_applications_study',
    };
    const indexName = indexMap[tableName];
    if (indexName) {
      await db.execute(`CREATE INDEX IF NOT EXISTS ${indexName} ON ${tableName}(study_id)`);
    }
  }
}

async function migrateTitlesAndHeadingsToStudy(db: Database): Promise<void> {
  const studies = await db.select<{ id: string; is_active: number }[]>(
    `SELECT id, is_active FROM studies ORDER BY is_active DESC, created_at ASC LIMIT 1`
  );
  const targetStudyId = studies[0]?.id;
  if (!targetStudyId) return;

  await db.execute(
    `UPDATE chapter_titles SET study_id = ? WHERE study_id IS NULL`,
    [targetStudyId]
  );
  await db.execute(
    `UPDATE section_headings SET study_id = ? WHERE study_id IS NULL`,
    [targetStudyId]
  );
  console.log('[SQLite] Migrated existing chapter titles and section headings to study', targetStudyId);
}

async function migrateSchema(
  db: Database,
  fromVersion: number,
  toVersion: number
): Promise<void> {
  console.log(`[SQLite] Migrating schema from v${fromVersion} to v${toVersion}`);

  // Version 1: Initial schema
  if (fromVersion < 1) {
    await createInitialSchema(db);
  }

  // Version 2: Add backup metadata tables
  if (fromVersion < 2) {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS backup_files (
        id TEXT PRIMARY KEY,
        filename TEXT NOT NULL,
        filepath TEXT,
        timestamp TEXT NOT NULL,
        size INTEGER NOT NULL DEFAULT 0
      )
    `);
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_backup_files_timestamp ON backup_files(timestamp)`);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS backup_data (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL
      )
    `);
    console.log('[SQLite] v2 migration: added backup_files and backup_data tables');
  }

  // Version 3: Add sync journal tables (change tracking, watermarks, config)
  if (fromVersion < 3) {
    // Change log: records every write for journal-based sync
    await db.execute(`
      CREATE TABLE IF NOT EXISTS change_log (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        table_name TEXT NOT NULL,
        op TEXT NOT NULL,
        row_id TEXT NOT NULL,
        data TEXT,
        updated_at TEXT NOT NULL,
        device_id TEXT NOT NULL,
        flushed INTEGER NOT NULL DEFAULT 0
      )
    `);
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_change_log_flushed ON change_log(flushed)`);
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_change_log_seq ON change_log(seq)`);

    // Sync watermarks: tracks last-processed seq per remote device
    await db.execute(`
      CREATE TABLE IF NOT EXISTS sync_watermarks (
        device_id TEXT PRIMARY KEY,
        last_seq INTEGER NOT NULL DEFAULT 0,
        last_file TEXT,
        updated_at TEXT NOT NULL
      )
    `);

    // Sync config: key-value pairs for sync settings
    await db.execute(`
      CREATE TABLE IF NOT EXISTS sync_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);

    console.log('[SQLite] v3 migration: added change_log, sync_watermarks, sync_config tables');
  }

  // Version 4: Add study_id to chapter_titles, section_headings, applications; migrate existing data
  if (fromVersion < 4) {
    await addStudyIdColumnIfMissing(db, 'section_headings');
    await addStudyIdColumnIfMissing(db, 'chapter_titles');
    await addStudyIdColumnIfMissing(db, 'applications');
    await migrateTitlesAndHeadingsToStudy(db);
    console.log('[SQLite] v4 migration: added study_id to chapter_titles, section_headings, applications');
  }

  // Version 5: Add people table
  if (fromVersion < 5) {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS people (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT DEFAULT 'pending',
        device_id TEXT
      )
    `);
    console.log('[SQLite] v5 migration: added people table');
  }

  // Version 6: Add keyword_exclusions table
  if (fromVersion < 6) {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS keyword_exclusions (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT DEFAULT 'pending',
        device_id TEXT
      )
    `);
    console.log('[SQLite] v6 migration: added keyword_exclusions table');
  }

  // Version 7: Drop five_w_and_h and contrasts tables
  if (fromVersion < 7) {
    await db.execute(`DROP TABLE IF EXISTS five_w_and_h`);
    await db.execute(`DROP TABLE IF EXISTS contrasts`);
    console.log('[SQLite] v7 migration: dropped five_w_and_h and contrasts tables');
  }

  // Version 8: Add scopes column to marking_presets (multi-scope support)
  if (fromVersion < 8) {
    // Use try/catch since ALTER TABLE ADD COLUMN fails if column already exists (no IF NOT EXISTS in SQLite)
    try {
      await db.execute(`ALTER TABLE marking_presets ADD COLUMN scopes TEXT`);
    } catch {
      // Column may already exist from a partial prior migration
    }
    await db.execute(`
      UPDATE marking_presets
      SET scopes = CASE
        WHEN book_scope IS NOT NULL AND chapter_scope IS NOT NULL
          THEN json_array(json_object('book', book_scope, 'chapter', chapter_scope))
        WHEN book_scope IS NOT NULL
          THEN json_array(json_object('book', book_scope))
        ELSE NULL
      END
      WHERE book_scope IS NOT NULL
    `);
    console.log('[SQLite] v8 migration: added scopes column to marking_presets');
  }

  // Version 9: Add entity_notes table for gnosis entity annotations
  if (fromVersion < 9) {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS entity_notes (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        study_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT DEFAULT 'pending',
        device_id TEXT
      )
    `);
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_entity_notes_study ON entity_notes(study_id)`);
    console.log('[SQLite] v9 migration: added entity_notes table');
  }

  // Version 10: Preserve appearance for symbol keywords gaining a renderable decoration.
  // Legacy symbol presets stored highlight.style='highlight' that never actually rendered
  // (the symbol branch dropped it). Now that decorations render alongside symbols, flip those
  // to 'none' so they keep their symbol-only look. Color-only presets (no symbol) were already
  // visible, so leave them as 'highlight'. Local-only fix (no change_log entry, does not sync).
  if (fromVersion < 10) {
    await db.execute(`
      UPDATE marking_presets
      SET highlight = json_set(highlight, '$.style', 'none')
      WHERE symbol IS NOT NULL
        AND json_extract(highlight, '$.style') = 'highlight'
    `);
    console.log('[SQLite] v10 migration: set symbol+highlight presets to marking none');
  }

  // Version 11: Backfill study_id columns from JSON data. Local saves and sync
  // apply historically wrote these tables without the study_id column, so study
  // cascade delete / orphan cleanup (which filter by the column) missed the rows.
  if (fromVersion < 11) {
    for (const table of STUDY_COLUMN_DATA_TABLES) {
      await db.execute(`
        UPDATE ${table}
        SET study_id = json_extract(data, '$.studyId')
        WHERE study_id IS NULL AND json_extract(data, '$.studyId') IS NOT NULL
      `);
    }
    console.log('[SQLite] v11 migration: backfilled study_id columns from JSON data');
  }

  // Version 12: Add reading plan tables, and seed the set of synced tables this
  // device has caught up on. A device that synced while it did not know these
  // tables skipped their journal entries, so the sync engine replays any synced
  // table missing from this set once. A brand-new install has nothing to catch up.
  if (fromVersion < 12) {
    await db.execute(READING_PLANS_TABLE_SQL);
    await db.execute(READING_PLAN_DAYS_TABLE_SQL);
    const caughtUp = fromVersion === 0 ? [...SYNCED_TABLES].sort() : TABLES_SYNCED_BEFORE_V12;
    await db.execute(
      `INSERT OR IGNORE INTO sync_config (key, value) VALUES (?, ?)`,
      [CAUGHT_UP_TABLES_CONFIG_KEY, JSON.stringify(caughtUp)]
    );
    console.log('[SQLite] v12 migration: added reading_plans and reading_plan_days tables');
  }

  // Version 13: Add finished chapters of reading plans. The table is missing from
  // a v12 device's caught-up set, so the sync engine replays it once.
  if (fromVersion < 13) {
    await db.execute(READING_PLAN_CHAPTERS_TABLE_SQL);
    console.log('[SQLite] v13 migration: added reading_plan_chapters table');
  }

  // Update schema version
  await db.execute(
    `INSERT OR REPLACE INTO schema_version (id, version, updated_at) VALUES (1, ?, ?)`,
    [toVersion, new Date().toISOString()]
  );
}

async function createInitialSchema(db: Database): Promise<void> {
  // Annotations table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS annotations (
      id TEXT PRIMARY KEY,
      module_id TEXT NOT NULL,
      type TEXT NOT NULL,
      data TEXT NOT NULL,
      preset_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_annotations_module ON annotations(module_id)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_annotations_type ON annotations(type)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_annotations_preset ON annotations(preset_id)`);

  // Section headings table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS section_headings (
      id TEXT PRIMARY KEY,
      before_ref TEXT NOT NULL,
      title TEXT NOT NULL,
      covers_until TEXT,
      study_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_section_headings_study ON section_headings(study_id)`);

  // Chapter titles table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS chapter_titles (
      id TEXT PRIMARY KEY,
      book TEXT NOT NULL,
      chapter INTEGER NOT NULL,
      title TEXT NOT NULL,
      theme TEXT,
      supporting_preset_ids TEXT,
      study_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_chapter_titles_book ON chapter_titles(book, chapter)`);

  // Notes table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      module_id TEXT NOT NULL,
      ref TEXT NOT NULL,
      range TEXT,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_notes_module ON notes(module_id)`);

  // Marking presets table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS marking_presets (
      id TEXT PRIMARY KEY,
      word TEXT,
      variants TEXT NOT NULL,
      symbol TEXT,
      highlight TEXT,
      category TEXT,
      description TEXT,
      auto_suggest INTEGER NOT NULL DEFAULT 1,
      usage_count INTEGER NOT NULL DEFAULT 0,
      book_scope TEXT,
      chapter_scope INTEGER,
      scopes TEXT,
      module_scope TEXT,
      study_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_marking_presets_word ON marking_presets(word)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_marking_presets_category ON marking_presets(category)`);

  // Studies table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS studies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      book TEXT,
      is_active INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);

  // Multi-translation views table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS multi_translation_views (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);

  // Observation lists table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS observation_lists (
      id TEXT PRIMARY KEY,
      key_word_id TEXT,
      study_id TEXT,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_observation_lists_keyword ON observation_lists(key_word_id)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_observation_lists_study ON observation_lists(study_id)`);

  // Time expressions table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS time_expressions (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);

  // Places table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS places (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);

  // People table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS people (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);

  // Conclusions table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS conclusions (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);

  // Interpretations table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS interpretations (
      id TEXT PRIMARY KEY,
      study_id TEXT,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_interpretations_study ON interpretations(study_id)`);

  // Applications table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      study_id TEXT,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_applications_study ON applications(study_id)`);

  // Preferences table (singleton)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS preferences (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT DEFAULT 'pending',
      device_id TEXT
    )
  `);

  // Reading history table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS reading_history (
      id TEXT PRIMARY KEY,
      module_id TEXT NOT NULL,
      book TEXT NOT NULL,
      chapter INTEGER NOT NULL,
      timestamp TEXT NOT NULL
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_reading_history_module ON reading_history(module_id)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_reading_history_timestamp ON reading_history(timestamp)`);

  // Chapter cache table (local only, not synced)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS chapter_cache (
      id TEXT PRIMARY KEY,
      module_id TEXT NOT NULL,
      book TEXT NOT NULL,
      chapter INTEGER NOT NULL,
      verses TEXT NOT NULL,
      cached_at TEXT NOT NULL
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_chapter_cache_module ON chapter_cache(module_id)`);

  // Translation cache table (local only, not synced)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS translation_cache (
      id TEXT PRIMARY KEY,
      translations TEXT NOT NULL,
      cached_at TEXT NOT NULL
    )
  `);

  // ESV rate limit state (local only, not synced)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS esv_rate_limit (
      id TEXT PRIMARY KEY,
      request_timestamps TEXT NOT NULL
    )
  `);

  // Backup metadata table
  await db.execute(`
    CREATE TABLE IF NOT EXISTS backup_files (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      filepath TEXT,
      timestamp TEXT NOT NULL,
      size INTEGER NOT NULL DEFAULT 0
    )
  `);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_backup_files_timestamp ON backup_files(timestamp)`);

  // Backup data table (for storing backup JSON when filesystem is unavailable)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS backup_data (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL
    )
  `);

  console.log('[SQLite] Initial schema created');
}

// ============================================================================
// Helper Functions
// ============================================================================

export function getDeviceId(): string {
  if (cachedDeviceId) return cachedDeviceId;
  throw new Error('[SQLite] getDeviceId called before DB init — await getSqliteDb() first');
}

function toISOString(date: Date | string | undefined): string {
  if (!date) return new Date().toISOString();
  if (typeof date === 'string') return date;
  return date.toISOString();
}

// ============================================================================
// Annotation Operations
// ============================================================================

export async function sqliteGetChapterAnnotations(
  moduleId: string,
  book: string,
  chapter: number
): Promise<Annotation[]> {
  const db = await getSqliteDb();
  const rows = await db.select<{ id: string; data: string }[]>(
    `SELECT id, data FROM annotations WHERE module_id = ?`,
    [moduleId]
  );

  return rows
    .map((row) => {
      const ann = JSON.parse(row.data) as Annotation;
      ann.createdAt = new Date(ann.createdAt);
      ann.updatedAt = new Date(ann.updatedAt);
      return ann;
    })
    .filter((ann) => {
      if (ann.type === 'symbol') {
        return ann.ref.book === book && ann.ref.chapter === chapter;
      }
      return ann.startRef.book === book && ann.startRef.chapter === chapter;
    });
}

/**
 * Count keyword marks (annotations linked to a preset) within a single book,
 * grouped by preset id. Symbol marks key off `ref.book`, highlights off
 * `startRef.book`. Used by the study report to show book-scoped keyword usage
 * rather than a preset's global mark count.
 */
export async function sqliteGetBookKeywordMarkCounts(book: string): Promise<Record<string, number>> {
  const db = await getSqliteDb();
  const rows = await db.select<{ preset_id: string; n: number }[]>(
    `SELECT preset_id, COUNT(*) AS n FROM annotations
     WHERE preset_id IS NOT NULL
       AND COALESCE(json_extract(data, '$.ref.book'), json_extract(data, '$.startRef.book')) = ?
     GROUP BY preset_id`,
    [book]
  );
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.preset_id] = row.n;
  return counts;
}

/**
 * Sync metadata for saving an already-synced remote row. When passed to a
 * structured save function it flips sync_status to 'synced' and uses the
 * remote's updated_at + device_id instead of a fresh local timestamp/device.
 * Absent (the local-write case) the row is written 'pending' with `now` and
 * this device's id. This lets applyStructuredUpsert reuse the save functions
 * as the single source of truth for each table's column layout.
 */
interface RemoteSyncMeta {
  updatedAt: string;
  deviceId: string;
}

export async function sqliteSaveAnnotation(annotation: Annotation, remote?: RemoteSyncMeta): Promise<string> {
  const db = await getSqliteDb();
  const syncStatus = remote ? 'synced' : 'pending';
  const updatedAt = remote?.updatedAt ?? toISOString(new Date());
  const deviceId = remote?.deviceId ?? getDeviceId();

  await db.execute(
    `INSERT OR REPLACE INTO annotations
     (id, module_id, type, data, preset_id, created_at, updated_at, sync_status, device_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      annotation.id,
      annotation.moduleId,
      annotation.type,
      JSON.stringify(annotation),
      annotation.presetId ?? null,
      toISOString(annotation.createdAt),
      updatedAt,
      syncStatus,
      deviceId,
    ]
  );

  return annotation.id;
}

export async function sqliteDeleteAnnotation(id: string): Promise<void> {
  const db = await getSqliteDb();
  await db.execute(`DELETE FROM annotations WHERE id = ?`, [id]);
}

// ============================================================================
// Section Heading Operations
// ============================================================================

export async function sqliteGetChapterHeadings(
  book: string,
  chapter: number,
  studyId?: string | null
): Promise<SectionHeading[]> {
  const db = await getSqliteDb();
  const likePattern = `%"book":"${book}","chapter":${chapter},%`;
  const rows = await db.select<
    {
      id: string;
      before_ref: string;
      title: string;
      covers_until: string | null;
      study_id: string | null;
      created_at: string;
      updated_at: string;
    }[]
  >(
    studyId
      ? `SELECT * FROM section_headings WHERE before_ref LIKE ? AND (study_id IS NULL OR study_id = ?)`
      : `SELECT * FROM section_headings WHERE before_ref LIKE ? AND study_id IS NULL`,
    studyId ? [likePattern, studyId] : [likePattern]
  );

  return rows.map((row) => ({
    id: row.id,
    beforeRef: JSON.parse(row.before_ref),
    title: row.title,
    coversUntil: row.covers_until ? JSON.parse(row.covers_until) : undefined,
    studyId: row.study_id ?? undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }));
}

export async function sqliteSaveSectionHeading(heading: SectionHeading, remote?: RemoteSyncMeta): Promise<string> {
  const db = await getSqliteDb();
  const syncStatus = remote ? 'synced' : 'pending';
  const updatedAt = remote?.updatedAt ?? toISOString(new Date());
  const deviceId = remote?.deviceId ?? getDeviceId();

  await db.execute(
    `INSERT OR REPLACE INTO section_headings
     (id, before_ref, title, covers_until, study_id, created_at, updated_at, sync_status, device_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      heading.id,
      JSON.stringify(heading.beforeRef),
      heading.title,
      heading.coversUntil ? JSON.stringify(heading.coversUntil) : null,
      heading.studyId ?? null,
      toISOString(heading.createdAt),
      updatedAt,
      syncStatus,
      deviceId,
    ]
  );

  return heading.id;
}

export async function sqliteDeleteSectionHeading(id: string): Promise<void> {
  const db = await getSqliteDb();
  await db.execute(`DELETE FROM section_headings WHERE id = ?`, [id]);
}

// ============================================================================
// Chapter Title Operations
// ============================================================================

export async function sqliteGetChapterTitle(
  book: string,
  chapter: number,
  studyId?: string | null
): Promise<ChapterTitle | undefined> {
  const db = await getSqliteDb();
  const rows = await db.select<
    {
      id: string;
      book: string;
      chapter: number;
      title: string;
      theme: string | null;
      supporting_preset_ids: string | null;
      study_id: string | null;
      created_at: string;
      updated_at: string;
    }[]
  >(
    studyId
      ? `SELECT * FROM chapter_titles WHERE book = ? AND chapter = ? AND (study_id IS NULL OR study_id = ?) ORDER BY CASE WHEN study_id = ? THEN 0 ELSE 1 END`
      : `SELECT * FROM chapter_titles WHERE book = ? AND chapter = ? AND study_id IS NULL`,
    studyId ? [book, chapter, studyId, studyId] : [book, chapter]
  );

  if (rows.length === 0) return undefined;

  const row = rows[0];
  return {
    id: row.id,
    book: row.book,
    chapter: row.chapter,
    title: row.title,
    theme: row.theme ?? undefined,
    supportingPresetIds: row.supporting_preset_ids
      ? JSON.parse(row.supporting_preset_ids)
      : undefined,
    studyId: row.study_id ?? undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export async function sqliteSaveChapterTitle(title: ChapterTitle, remote?: RemoteSyncMeta): Promise<string> {
  const db = await getSqliteDb();
  const syncStatus = remote ? 'synced' : 'pending';
  const updatedAt = remote?.updatedAt ?? toISOString(new Date());
  const deviceId = remote?.deviceId ?? getDeviceId();

  await db.execute(
    `INSERT OR REPLACE INTO chapter_titles
     (id, book, chapter, title, theme, supporting_preset_ids, study_id, created_at, updated_at, sync_status, device_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      title.id,
      title.book,
      title.chapter,
      title.title,
      title.theme ?? null,
      title.supportingPresetIds ? JSON.stringify(title.supportingPresetIds) : null,
      title.studyId ?? null,
      toISOString(title.createdAt),
      updatedAt,
      syncStatus,
      deviceId,
    ]
  );

  return title.id;
}

export async function sqliteDeleteChapterTitle(id: string): Promise<void> {
  const db = await getSqliteDb();
  await db.execute(`DELETE FROM chapter_titles WHERE id = ?`, [id]);
}

// ============================================================================
// Note Operations
// ============================================================================

export async function sqliteGetChapterNotes(
  moduleId: string,
  book: string,
  chapter: number
): Promise<Note[]> {
  const db = await getSqliteDb();
  const normalizedModuleId = moduleId.toUpperCase();

  const rows = await db.select<
    {
      id: string;
      module_id: string;
      ref: string;
      range: string | null;
      content: string;
      created_at: string;
      updated_at: string;
    }[]
  >(`SELECT * FROM notes WHERE UPPER(module_id) = ?`, [normalizedModuleId]);

  return rows
    .map((row) => ({
      id: row.id,
      moduleId: row.module_id,
      ref: JSON.parse(row.ref),
      range: row.range ? JSON.parse(row.range) : undefined,
      content: row.content,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    }))
    .filter((note) => {
      if (note.range) {
        return note.range.start.book === book && note.range.start.chapter === chapter;
      }
      return note.ref.book === book && note.ref.chapter === chapter;
    });
}

export async function sqliteSaveNote(note: Note, remote?: RemoteSyncMeta): Promise<string> {
  const db = await getSqliteDb();
  const syncStatus = remote ? 'synced' : 'pending';
  const updatedAt = remote?.updatedAt ?? toISOString(new Date());
  const deviceId = remote?.deviceId ?? getDeviceId();

  await db.execute(
    `INSERT OR REPLACE INTO notes
     (id, module_id, ref, range, content, created_at, updated_at, sync_status, device_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      note.id,
      note.moduleId,
      JSON.stringify(note.ref),
      note.range ? JSON.stringify(note.range) : null,
      note.content,
      toISOString(note.createdAt),
      updatedAt,
      syncStatus,
      deviceId,
    ]
  );

  return note.id;
}

export async function sqliteDeleteNote(id: string): Promise<void> {
  const db = await getSqliteDb();
  await db.execute(`DELETE FROM notes WHERE id = ?`, [id]);
}

// ============================================================================
// Marking Preset Operations
// ============================================================================

interface MarkingPresetRow {
  id: string;
  word: string | null;
  variants: string;
  symbol: string | null;
  highlight: string | null;
  category: string | null;
  description: string | null;
  auto_suggest: number;
  usage_count: number;
  book_scope: string | null;
  chapter_scope: number | null;
  scopes: string | null;
  module_scope: string | null;
  study_id: string | null;
  created_at: string;
  updated_at: string;
}

function mapMarkingPresetRow(row: MarkingPresetRow): MarkingPreset {
  return {
    id: row.id,
    word: row.word ?? undefined,
    variants: JSON.parse(row.variants),
    symbol: (row.symbol ?? undefined) as MarkingPreset['symbol'],
    highlight: row.highlight ? JSON.parse(row.highlight) : undefined,
    category: (row.category ?? undefined) as MarkingPreset['category'],
    description: row.description ?? undefined,
    autoSuggest: row.auto_suggest === 1,
    usageCount: row.usage_count,
    scopes: row.scopes ? JSON.parse(row.scopes) : undefined,
    moduleScope: row.module_scope ?? undefined,
    studyId: row.study_id ?? undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export async function sqliteGetAllMarkingPresets(): Promise<MarkingPreset[]> {
  const db = await getSqliteDb();
  const rows = await db.select<MarkingPresetRow[]>(`SELECT * FROM marking_presets`);
  return rows.map(mapMarkingPresetRow);
}

/** Single-row fetch by id — avoids loading + parsing the whole table on the marking hot path. */
export async function sqliteGetMarkingPreset(id: string): Promise<MarkingPreset | undefined> {
  const db = await getSqliteDb();
  const rows = await db.select<MarkingPresetRow[]>(
    `SELECT * FROM marking_presets WHERE id = ?`,
    [id]
  );
  return rows[0] ? mapMarkingPresetRow(rows[0]) : undefined;
}

export async function sqliteSaveMarkingPreset(preset: MarkingPreset, remote?: RemoteSyncMeta): Promise<string> {
  const db = await getSqliteDb();
  const syncStatus = remote ? 'synced' : 'pending';
  const updatedAt = remote?.updatedAt ?? toISOString(new Date());
  const deviceId = remote?.deviceId ?? getDeviceId();

  // Normalize legacy bookScope/chapterScope (from older devices synced in) into
  // the scopes array. Local writes already carry scopes, so this is a no-op for
  // them; it only matters when applying a remote row that predates scopes.
  const legacy = preset as MarkingPreset & { bookScope?: string; chapterScope?: number };
  const scopes = legacy.scopes ?? (legacy.bookScope
    ? [{ book: legacy.bookScope, ...(legacy.chapterScope !== undefined ? { chapter: legacy.chapterScope } : {}) }]
    : undefined);
  const firstScope = scopes?.[0];

  await db.execute(
    `INSERT OR REPLACE INTO marking_presets
     (id, word, variants, symbol, highlight, category, description, auto_suggest, usage_count,
      book_scope, chapter_scope, scopes, module_scope, study_id, created_at, updated_at, sync_status, device_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      preset.id,
      preset.word ?? null,
      JSON.stringify(preset.variants),
      preset.symbol ?? null,
      preset.highlight ? JSON.stringify(preset.highlight) : null,
      preset.category ?? null,
      preset.description ?? null,
      preset.autoSuggest ? 1 : 0,
      preset.usageCount ?? 0,
      firstScope?.book ?? null,
      firstScope?.chapter ?? null,
      scopes ? JSON.stringify(scopes) : null,
      preset.moduleScope ?? null,
      preset.studyId ?? null,
      toISOString(preset.createdAt),
      updatedAt,
      syncStatus,
      deviceId,
    ]
  );

  return preset.id;
}

export async function sqliteDeleteMarkingPreset(id: string): Promise<void> {
  const db = await getSqliteDb();
  // Cascade-delete all entities linked to this preset
  await db.execute(`DELETE FROM annotations WHERE preset_id = ?`, [id]);
  await db.execute(`DELETE FROM keyword_exclusions WHERE json_extract(data, '$.presetId') = ?`, [id]);
  await db.execute(`DELETE FROM places WHERE json_extract(data, '$.presetId') = ?`, [id]);
  await db.execute(`DELETE FROM people WHERE json_extract(data, '$.presetId') = ?`, [id]);
  await db.execute(`DELETE FROM time_expressions WHERE json_extract(data, '$.presetId') = ?`, [id]);
  await db.execute(`DELETE FROM conclusions WHERE json_extract(data, '$.presetId') = ?`, [id]);
  await db.execute(`DELETE FROM marking_presets WHERE id = ?`, [id]);
}

// ============================================================================
// Study Operations
// ============================================================================

export async function sqliteGetAllStudies(): Promise<Study[]> {
  const db = await getSqliteDb();
  const rows = await db.select<
    {
      id: string;
      name: string;
      book: string | null;
      is_active: number;
      created_at: string;
      updated_at: string;
    }[]
  >(`SELECT * FROM studies`);

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    book: row.book ?? undefined,
    isActive: row.is_active === 1,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }));
}

export async function sqliteSaveStudy(study: Study, remote?: RemoteSyncMeta): Promise<string> {
  const db = await getSqliteDb();
  const syncStatus = remote ? 'synced' : 'pending';
  const updatedAt = remote?.updatedAt ?? toISOString(new Date());
  const deviceId = remote?.deviceId ?? getDeviceId();

  await db.execute(
    `INSERT OR REPLACE INTO studies
     (id, name, book, is_active, created_at, updated_at, sync_status, device_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      study.id,
      study.name,
      study.book ?? null,
      study.isActive ? 1 : 0,
      toISOString(study.createdAt),
      updatedAt,
      syncStatus,
      deviceId,
    ]
  );

  return study.id;
}

export async function sqliteDeleteStudy(id: string): Promise<void> {
  const db = await getSqliteDb();
  await db.execute(`DELETE FROM studies WHERE id = ?`, [id]);
}

/**
 * Find IDs of all records scoped to a study, across all relevant tables.
 * Used to log sync changes before cascade-deleting.
 */
export async function sqliteFindStudyScopedIds(studyId: string): Promise<{ table: string; ids: string[] }[]> {
  const db = await getSqliteDb();
  const results: { table: string; ids: string[] }[] = [];

  // Tables with a direct study_id column
  for (const table of STUDY_SCOPED_COLUMN_TABLES) {
    const rows = await db.select<{ id: string }[]>(
      `SELECT id FROM ${table} WHERE study_id = ?`, [studyId]
    );
    if (rows.length > 0) {
      results.push({ table, ids: rows.map(r => r.id) });
    }
  }

  // Collect preset IDs that belong to this study (for presetId-based orphan lookup)
  const studyPresetIds = results.find(r => r.table === 'marking_presets')?.ids ?? [];

  // Observation tables: match by studyId OR presetId linked to this study's presets
  const observationTables = ['places', 'people', 'time_expressions', 'conclusions'];
  for (const table of observationTables) {
    let query = `SELECT id FROM ${table} WHERE json_extract(data, '$.studyId') = ?`;
    const params: string[] = [studyId];

    if (studyPresetIds.length > 0) {
      const placeholders = studyPresetIds.map(() => '?').join(',');
      query += ` OR json_extract(data, '$.presetId') IN (${placeholders})`;
      params.push(...studyPresetIds);
    }

    const rows = await db.select<{ id: string }[]>(query, params);
    if (rows.length > 0) {
      results.push({ table, ids: rows.map(r => r.id) });
    }
  }

  // keyword_exclusions with studyId in JSON data
  const exclusionRows = await db.select<{ id: string }[]>(
    `SELECT id FROM keyword_exclusions WHERE json_extract(data, '$.studyId') = ?`, [studyId]
  );
  if (exclusionRows.length > 0) {
    const existing = results.find(r => r.table === 'keyword_exclusions');
    if (existing) {
      const idSet = new Set([...existing.ids, ...exclusionRows.map(r => r.id)]);
      existing.ids = [...idSet];
    } else {
      results.push({ table: 'keyword_exclusions', ids: exclusionRows.map(r => r.id) });
    }
  }

  return results;
}

/**
 * Delete all records scoped to a study across all relevant tables.
 */
export async function sqliteCascadeDeleteStudy(studyId: string): Promise<void> {
  const db = await getSqliteDb();

  // Delete keyword_exclusions first (references presets; studyId is in JSON data)
  await db.execute(
    `DELETE FROM keyword_exclusions WHERE json_extract(data, '$.studyId') = ?`,
    [studyId]
  );

  // Tables with a direct study_id column
  for (const table of STUDY_SCOPED_COLUMN_TABLES) {
    await db.execute(`DELETE FROM ${table} WHERE study_id = ?`, [studyId]);
  }

  // Observation tables with studyId or presetId in JSON data
  // Delete if studyId matches OR if presetId pointed to one of the study's (now-deleted) presets
  const observationTables = ['places', 'people', 'time_expressions', 'conclusions'];
  for (const table of observationTables) {
    await db.execute(
      `DELETE FROM ${table} WHERE json_extract(data, '$.studyId') = ? OR (json_extract(data, '$.presetId') IS NOT NULL AND json_extract(data, '$.presetId') NOT IN (SELECT id FROM marking_presets))`,
      [studyId]
    );
  }

  await db.execute(`DELETE FROM studies WHERE id = ?`, [studyId]);
}

/**
 * Delete orphaned records whose study no longer exists.
 * Runs at startup to clean up after past deletions that didn't cascade.
 */
export async function sqliteCleanupOrphanedStudyRecords(): Promise<number> {
  const db = await getSqliteDb();
  let totalDeleted = 0;

  // Tables with a direct study_id column
  for (const table of STUDY_SCOPED_COLUMN_TABLES) {
    const result = await db.execute(
      `DELETE FROM ${table} WHERE study_id IS NOT NULL AND study_id NOT IN (SELECT id FROM studies)`,
      []
    );
    totalDeleted += result.rowsAffected;
  }

  // Tables with studyId inside JSON data column
  const jsonTables = ['places', 'people', 'time_expressions', 'conclusions', 'keyword_exclusions'];
  for (const table of jsonTables) {
    const result = await db.execute(
      `DELETE FROM ${table} WHERE json_extract(data, '$.studyId') IS NOT NULL AND json_extract(data, '$.studyId') NOT IN (SELECT id FROM studies)`,
      []
    );
    totalDeleted += result.rowsAffected;
  }

  // Observation tables with presetId in JSON data — delete if preset no longer exists
  const presetLinkedTables = ['places', 'people', 'time_expressions', 'conclusions'];
  for (const table of presetLinkedTables) {
    const result = await db.execute(
      `DELETE FROM ${table} WHERE json_extract(data, '$.presetId') IS NOT NULL AND json_extract(data, '$.presetId') NOT IN (SELECT id FROM marking_presets)`,
      []
    );
    totalDeleted += result.rowsAffected;
  }

  if (totalDeleted > 0) {
    console.log(`[SQLite] Cleaned up ${totalDeleted} orphaned record(s) from deleted studies`);
  }

  return totalDeleted;
}

// ============================================================================
// Preferences Operations
// ============================================================================

export async function sqliteGetPreferences(): Promise<UserPreferences | null> {
  const db = await getSqliteDb();
  const rows = await db.select<{ id: string; data: string }[]>(
    `SELECT * FROM preferences WHERE id = 'main'`
  );

  if (rows.length === 0) return null;

  const prefs = JSON.parse(rows[0].data) as UserPreferences;
  return prefs;
}

export async function sqliteSavePreferences(prefs: UserPreferences): Promise<void> {
  const db = await getSqliteDb();
  const now = toISOString(new Date());
  const deviceId = getDeviceId();

  await db.execute(
    `INSERT OR REPLACE INTO preferences (id, data, updated_at, sync_status, device_id)
     VALUES ('main', ?, ?, 'pending', ?)`,
    [JSON.stringify(prefs), now, deviceId]
  );
}

// ============================================================================
// Generic Data Operations (for observation types)
// ============================================================================

// Whitelist of valid table names to prevent SQL injection
function validateTableName(tableName: string): void {
  if (!VALID_TABLE_NAMES.has(tableName)) {
    throw new Error(`Invalid table name: ${tableName}`);
  }
}

function safeJsonParse<T>(json: string, fallback: T): T {
  try {
    return JSON.parse(json) as T;
  } catch (error) {
    console.error('[SQLite] Failed to parse JSON:', error);
    return fallback;
  }
}

export async function sqliteCountRows(tableName: string): Promise<number> {
  validateTableName(tableName);
  const db = await getSqliteDb();
  const rows = await db.select<{ count: number }[]>(
    `SELECT COUNT(*) as count FROM ${tableName}`
  );
  return rows[0]?.count ?? 0;
}

export async function sqliteGetAllFromTable<T>(tableName: string): Promise<T[]> {
  validateTableName(tableName);
  const db = await getSqliteDb();
  const rows = await db.select<{ id: string; data: string }[]>(
    `SELECT id, data FROM ${tableName}`
  );

  return rows
    .map((row) => safeJsonParse<T | null>(row.data, null))
    .filter((item): item is T => item !== null);
}

export async function sqliteSaveToTable<T extends { id: string; createdAt?: Date }>(
  tableName: string,
  item: T
): Promise<string> {
  validateTableName(tableName);
  const db = await getSqliteDb();
  const now = toISOString(new Date());
  const deviceId = getDeviceId();
  // Preserve original createdAt if it exists, otherwise use current time
  const createdAt = item.createdAt ? toISOString(item.createdAt) : now;

  await db.execute(
    `INSERT OR REPLACE INTO ${tableName} (id, data, created_at, updated_at, sync_status, device_id)
     VALUES (?, ?, ?, ?, 'pending', ?)`,
    [item.id, JSON.stringify(item), createdAt, now, deviceId]
  );

  return item.id;
}

export async function sqliteSaveToTableWithStudyId<T extends { id: string; createdAt?: Date }>(
  tableName: string,
  item: T,
  studyId?: string
): Promise<string> {
  validateTableName(tableName);
  const db = await getSqliteDb();
  const now = toISOString(new Date());
  const deviceId = getDeviceId();
  const createdAt = item.createdAt ? toISOString(item.createdAt) : now;

  await db.execute(
    `INSERT OR REPLACE INTO ${tableName} (id, data, study_id, created_at, updated_at, sync_status, device_id)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
    [item.id, JSON.stringify(item), studyId ?? null, createdAt, now, deviceId]
  );

  return item.id;
}

export async function sqliteDeleteFromTable(tableName: string, id: string): Promise<void> {
  validateTableName(tableName);
  const db = await getSqliteDb();
  await db.execute(`DELETE FROM ${tableName} WHERE id = ?`, [id]);
}

// ============================================================================
// Bulk Export/Import for Migration
// ============================================================================

export interface SqliteExportData {
  annotations: Annotation[];
  sectionHeadings: SectionHeading[];
  chapterTitles: ChapterTitle[];
  notes: Note[];
  markingPresets: MarkingPreset[];
  studies: Study[];
  multiTranslationViews: MultiTranslationView[];
  observationLists: ObservationList[];
  timeExpressions: TimeExpression[];
  places: Place[];
  people: Person[];
  conclusions: Conclusion[];
  interpretations: InterpretationEntry[];
  applications: ApplicationEntry[];
  entityNotes: EntityNote[];
  keywordExclusions: KeywordExclusion[];
  readingPlans: ReadingPlan[];
  readingPlanDays: ReadingPlanDay[];
  readingPlanChapters: ReadingPlanChapter[];
  preferences: UserPreferences | null;
}

export async function sqliteExportAll(): Promise<SqliteExportData> {
  const db = await getSqliteDb();

  // Get annotations
  const annotationRows = await db.select<{ data: string }[]>(`SELECT data FROM annotations`);
  const annotations = annotationRows.map((r) => {
    const ann = JSON.parse(r.data) as Annotation;
    ann.createdAt = new Date(ann.createdAt);
    ann.updatedAt = new Date(ann.updatedAt);
    return ann;
  });

  // Get other data
  const markingPresets = await sqliteGetAllMarkingPresets();
  const studies = await sqliteGetAllStudies();
  const preferences = await sqliteGetPreferences();

  // Get observation data
  const timeExpressions = await sqliteGetAllFromTable<TimeExpression>('time_expressions');
  const places = await sqliteGetAllFromTable<Place>('places');
  const people = await sqliteGetAllFromTable<Person>('people');
  const conclusions = await sqliteGetAllFromTable<Conclusion>('conclusions');
  const interpretations = await sqliteGetAllFromTable<InterpretationEntry>('interpretations');
  const applications = await sqliteGetAllFromTable<ApplicationEntry>('applications');
  const observationLists = await sqliteGetAllFromTable<ObservationList>('observation_lists');
  const multiTranslationViews = await sqliteGetAllFromTable<MultiTranslationView>('multi_translation_views');
  const entityNotes = await sqliteGetAllFromTable<EntityNote>('entity_notes');
  const keywordExclusions = await sqliteGetAllFromTable<KeywordExclusion>('keyword_exclusions');
  const readingPlans = await sqliteGetAllFromTable<ReadingPlan>('reading_plans');
  const readingPlanDays = await sqliteGetAllFromTable<ReadingPlanDay>('reading_plan_days');
  const readingPlanChapters = await sqliteGetAllFromTable<ReadingPlanChapter>('reading_plan_chapters');

  // Get headings and titles
  const headingRows = await db.select<
    {
      id: string;
      before_ref: string;
      title: string;
      covers_until: string | null;
      study_id: string | null;
      created_at: string;
      updated_at: string;
    }[]
  >(`SELECT * FROM section_headings`);
  const sectionHeadings = headingRows.map((row) => ({
    id: row.id,
    beforeRef: JSON.parse(row.before_ref),
    title: row.title,
    coversUntil: row.covers_until ? JSON.parse(row.covers_until) : undefined,
    studyId: row.study_id ?? undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }));

  const titleRows = await db.select<
    {
      id: string;
      book: string;
      chapter: number;
      title: string;
      theme: string | null;
      supporting_preset_ids: string | null;
      study_id: string | null;
      created_at: string;
      updated_at: string;
    }[]
  >(`SELECT * FROM chapter_titles`);
  const chapterTitles = titleRows.map((row) => ({
    id: row.id,
    book: row.book,
    chapter: row.chapter,
    title: row.title,
    theme: row.theme ?? undefined,
    supportingPresetIds: row.supporting_preset_ids
      ? JSON.parse(row.supporting_preset_ids)
      : undefined,
    studyId: row.study_id ?? undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }));

  const noteRows = await db.select<
    {
      id: string;
      module_id: string;
      ref: string;
      range: string | null;
      content: string;
      created_at: string;
      updated_at: string;
    }[]
  >(`SELECT * FROM notes`);
  const notes = noteRows.map((row) => ({
    id: row.id,
    moduleId: row.module_id,
    ref: JSON.parse(row.ref),
    range: row.range ? JSON.parse(row.range) : undefined,
    content: row.content,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }));

  return {
    annotations,
    sectionHeadings,
    chapterTitles,
    notes,
    markingPresets,
    studies,
    multiTranslationViews,
    observationLists,
    timeExpressions,
    places,
    people,
    conclusions,
    interpretations,
    applications,
    entityNotes,
    keywordExclusions,
    readingPlans,
    readingPlanDays,
    readingPlanChapters,
    preferences,
  };
}

export async function sqliteImportAll(data: SqliteExportData): Promise<void> {
  // Ensure database is initialized before importing
  await getSqliteDb();

  // Import in transaction for consistency
  // Note: tauri-plugin-sql doesn't support transactions directly,
  // so we'll just do sequential inserts

  // Import annotations
  for (const ann of data.annotations) {
    await sqliteSaveAnnotation(ann);
  }

  // Import section headings
  for (const heading of data.sectionHeadings) {
    await sqliteSaveSectionHeading(heading);
  }

  // Import chapter titles
  for (const title of data.chapterTitles) {
    await sqliteSaveChapterTitle(title);
  }

  // Import notes
  for (const note of data.notes) {
    await sqliteSaveNote(note);
  }

  // Import marking presets
  for (const preset of data.markingPresets) {
    await sqliteSaveMarkingPreset(preset);
  }

  // Import studies
  for (const study of data.studies) {
    await sqliteSaveStudy(study);
  }

  // Import observation data
  for (const item of data.timeExpressions) {
    await sqliteSaveToTable('time_expressions', item);
  }
  for (const item of data.places) {
    await sqliteSaveToTable('places', item);
  }
  for (const item of data.people) {
    await sqliteSaveToTable('people', item);
  }
  for (const item of data.conclusions) {
    await sqliteSaveToTable('conclusions', item);
  }
  for (const item of data.interpretations) {
    await sqliteSaveToTableWithStudyId('interpretations', item, item.studyId);
  }
  for (const item of data.applications) {
    await sqliteSaveToTableWithStudyId('applications', item, item.studyId);
  }
  for (const item of data.observationLists) {
    await sqliteSaveToTableWithStudyId('observation_lists', item, item.studyId);
  }
  for (const item of data.multiTranslationViews) {
    await sqliteSaveToTable('multi_translation_views', item);
  }
  for (const item of data.entityNotes) {
    await sqliteSaveToTableWithStudyId('entity_notes', item, item.studyId);
  }
  for (const item of data.keywordExclusions) {
    await sqliteSaveToTable('keyword_exclusions', item);
  }
  for (const item of data.readingPlans ?? []) {
    await sqliteSaveToTable('reading_plans', item);
  }
  for (const item of data.readingPlanDays ?? []) {
    await sqliteSaveToTable('reading_plan_days', item);
  }
  for (const item of data.readingPlanChapters ?? []) {
    await sqliteSaveToTable('reading_plan_chapters', item);
  }

  // Import preferences
  if (data.preferences) {
    await sqliteSavePreferences(data.preferences);
  }
}

// ============================================================================
// Change Tracking for Sync
// ============================================================================

/** Tables that are synced between devices via the journal */
/**
 * Record a change in the change_log for sync.
 * Called after every write to a synced table.
 */
export async function recordChange(
  tableName: string,
  op: 'upsert' | 'delete',
  rowId: string,
  data?: string | null
): Promise<void> {
  if (!SYNCED_TABLES.has(tableName)) return;

  const db = await getSqliteDb();
  const now = new Date().toISOString();
  const deviceId = getDeviceId();

  await db.execute(
    `INSERT INTO change_log (table_name, op, row_id, data, updated_at, device_id, flushed)
     VALUES (?, ?, ?, ?, ?, ?, 0)`,
    [tableName, op, rowId, data ?? null, now, deviceId]
  );
}

/** One change for recordChanges. `data` is the JSON row of an upsert. */
export interface LoggedChange {
  table: string;
  op: 'upsert' | 'delete';
  id: string;
  data?: string;
}

/**
 * Record many changes in one statement, so either all of them sync or none do.
 */
export async function recordChanges(changes: readonly LoggedChange[]): Promise<void> {
  const synced = changes.filter((c) => SYNCED_TABLES.has(c.table));
  if (synced.length === 0) return;

  const db = await getSqliteDb();
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO change_log (table_name, op, row_id, data, updated_at, device_id, flushed)
     SELECT json_extract(value, '$.table'), json_extract(value, '$.op'), json_extract(value, '$.id'),
            json_extract(value, '$.data'), ?, ?, 0
     FROM json_each(?)`,
    [now, getDeviceId(), JSON.stringify(synced)]
  );
}

/** The ids of every row in `tableName`, including rows whose data can't be parsed. */
export async function sqliteGetRowIds(tableName: string): Promise<string[]> {
  validateTableName(tableName);
  const db = await getSqliteDb();
  const rows = await db.select<{ id: string }[]>(`SELECT id FROM ${tableName}`);
  return rows.map((row) => row.id);
}

/**
 * Get unflushed changes from the change_log.
 */
export async function getUnflushedChanges(): Promise<{
  seq: number;
  table_name: string;
  op: string;
  row_id: string;
  data: string | null;
  updated_at: string;
  device_id: string;
}[]> {
  const db = await getSqliteDb();
  return db.select(
    `SELECT seq, table_name, op, row_id, data, updated_at, device_id
     FROM change_log WHERE flushed = 0 ORDER BY seq ASC`
  );
}

/**
 * Mark changes as flushed (written to journal file).
 */
export async function markChangesFlushed(upToSeq: number): Promise<void> {
  const db = await getSqliteDb();
  await db.execute(
    `UPDATE change_log SET flushed = 1 WHERE seq <= ? AND flushed = 0`,
    [upToSeq]
  );
}

/**
 * Delete flushed changes older than a given seq (for compaction).
 */
export async function pruneChangeLog(olderThanSeq: number): Promise<void> {
  const db = await getSqliteDb();
  await db.execute(
    `DELETE FROM change_log WHERE seq <= ? AND flushed = 1`,
    [olderThanSeq]
  );
}

// ============================================================================
// Sync Watermarks
// ============================================================================

/**
 * Get the sync watermark for a remote device.
 */
export async function getSyncWatermark(remoteDeviceId: string): Promise<number> {
  const db = await getSqliteDb();
  const rows = await db.select<{ last_seq: number }[]>(
    `SELECT last_seq FROM sync_watermarks WHERE device_id = ?`,
    [remoteDeviceId]
  );
  return rows[0]?.last_seq ?? 0;
}

/** Whether this device has ever pulled from a peer, i.e. has any sync history. */
export async function hasSyncWatermarks(): Promise<boolean> {
  const db = await getSqliteDb();
  const rows = await db.select<{ n: number }[]>(`SELECT COUNT(*) AS n FROM sync_watermarks`);
  return (rows[0]?.n ?? 0) > 0;
}

/**
 * Update the sync watermark for a remote device.
 */
export async function setSyncWatermark(remoteDeviceId: string, lastSeq: number): Promise<void> {
  const db = await getSqliteDb();
  await db.execute(
    `INSERT OR REPLACE INTO sync_watermarks (device_id, last_seq, updated_at)
     VALUES (?, ?, ?)`,
    [remoteDeviceId, lastSeq, new Date().toISOString()]
  );
}

/**
 * Clear all per-device pull watermarks. Used on account deletion so a later
 * re-sign-in (possibly to a re-created remote) bootstraps cleanly rather than
 * skipping low-seq entries against stale watermarks. This is sync bookkeeping
 * only — it does not touch user study data.
 */
export async function clearSyncWatermarks(): Promise<void> {
  const db = await getSqliteDb();
  await db.execute(`DELETE FROM sync_watermarks`);
}

// ============================================================================
// Sync Config
// ============================================================================

/**
 * Get a sync config value.
 */
export async function getSyncConfig(key: string): Promise<string | null> {
  const db = await getSqliteDb();
  const rows = await db.select<{ value: string }[]>(
    `SELECT value FROM sync_config WHERE key = ?`,
    [key]
  );
  return rows[0]?.value ?? null;
}

/**
 * Set a sync config value.
 */
export async function setSyncConfig(key: string, value: string): Promise<void> {
  const db = await getSqliteDb();
  await db.execute(
    `INSERT OR REPLACE INTO sync_config (key, value) VALUES (?, ?)`,
    [key, value]
  );
}

// ============================================================================
// Apply Remote Changes (for sync engine)
// ============================================================================

/**
 * Apply a remote change from another device's journal.
 * Uses newest-wins conflict resolution based on updated_at.
 *
 * `fromJournal` says `remoteUpdatedAt` is when the change was made. A snapshot
 * row only carries the row's own date, which a restore leaves as it was, so it
 * can't be compared with a deletion made here.
 */
export async function applyRemoteChange(
  tableName: string,
  op: 'upsert' | 'delete',
  rowId: string,
  data: string | null,
  remoteUpdatedAt: string,
  remoteDeviceId: string,
  fromJournal = false
): Promise<boolean> {
  validateTableName(tableName);
  const db = await getSqliteDb();

  if (op === 'delete') {
    // For deletes, check if local record is newer
    const existing = await db.select<{ updated_at: string }[]>(
      `SELECT updated_at FROM ${tableName} WHERE id = ?`,
      [rowId]
    );
    if (existing.length > 0 && existing[0].updated_at > remoteUpdatedAt) {
      return false; // Local is newer, skip
    }
    await db.execute(`DELETE FROM ${tableName} WHERE id = ?`, [rowId]);
    return true;
  }

  // For upserts, check if local record is newer
  const existing = await db.select<{ updated_at: string }[]>(
    `SELECT updated_at FROM ${tableName} WHERE id = ?`,
    [rowId]
  );
  if (existing.length > 0 && existing[0].updated_at > remoteUpdatedAt) {
    return false; // Local is newer, skip
  }

  if (!data) return false;

  // A row deleted here leaves nothing to compare with, so an edit made on
  // another device before that delete would bring it back on this device only.
  if (fromJournal && existing.length === 0) {
    const deleted = await db.select<{ seq: number }[]>(
      `SELECT seq FROM change_log
       WHERE op = 'delete' AND table_name = ? AND row_id = ? AND updated_at > ? LIMIT 1`,
      [tableName, rowId, remoteUpdatedAt]
    );
    if (deleted.length > 0) return false;
  }

  // Apply based on table type
  if (tableName === 'preferences') {
    await db.execute(
      `INSERT OR REPLACE INTO preferences (id, data, updated_at, sync_status, device_id)
       VALUES (?, ?, ?, 'synced', ?)`,
      [rowId, data, remoteUpdatedAt, remoteDeviceId]
    );
  } else if (['annotations', 'section_headings', 'chapter_titles', 'notes', 'marking_presets', 'studies'].includes(tableName)) {
    // Tables with structured columns — parse data and upsert
    await applyStructuredUpsert(tableName, data, remoteUpdatedAt, remoteDeviceId);
  } else {
    // Generic data tables (observation types) — use the data column approach
    const parsed = JSON.parse(data);
    const createdAt = parsed.createdAt ? new Date(parsed.createdAt).toISOString() : remoteUpdatedAt;
    if (STUDY_COLUMN_DATA_TABLES.has(tableName)) {
      // Study cascade delete and orphan cleanup filter these tables by the
      // study_id column, so it must be populated on synced rows too.
      await db.execute(
        `INSERT OR REPLACE INTO ${tableName} (id, data, study_id, created_at, updated_at, sync_status, device_id)
         VALUES (?, ?, ?, ?, ?, 'synced', ?)`,
        [rowId, data, parsed.studyId ?? null, createdAt, remoteUpdatedAt, remoteDeviceId]
      );
    } else {
      await db.execute(
        `INSERT OR REPLACE INTO ${tableName} (id, data, created_at, updated_at, sync_status, device_id)
         VALUES (?, ?, ?, ?, 'synced', ?)`,
        [rowId, data, createdAt, remoteUpdatedAt, remoteDeviceId]
      );
    }
  }

  return true;
}

/**
 * Apply an upsert to a table with structured columns.
 */
async function applyStructuredUpsert(
  tableName: string,
  data: string,
  updatedAt: string,
  deviceId: string
): Promise<void> {
  // Route through the local save functions (single source of truth for each
  // table's column layout), passing remote sync metadata so the row is written
  // 'synced' with the remote's timestamp/device instead of a fresh local one.
  const parsed = JSON.parse(data);
  const remote: RemoteSyncMeta = { updatedAt, deviceId };

  switch (tableName) {
    case 'annotations':
      await sqliteSaveAnnotation(parsed, remote);
      break;
    case 'section_headings':
      await sqliteSaveSectionHeading(parsed, remote);
      break;
    case 'chapter_titles':
      await sqliteSaveChapterTitle(parsed, remote);
      break;
    case 'notes':
      await sqliteSaveNote(parsed, remote);
      break;
    case 'marking_presets':
      await sqliteSaveMarkingPreset(parsed, remote);
      break;
    case 'studies':
      await sqliteSaveStudy(parsed, remote);
      break;
  }
}

// ============================================================================
// Clear Database
// ============================================================================

export async function sqliteClearDatabase(): Promise<void> {
  const db = await getSqliteDb();

  for (const table of CLEARED_TABLES) {
    await db.execute(`DELETE FROM ${table}`);
  }

  // Dispatch event to notify stores
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('databaseCleared'));
  }
}

// ============================================================================
// Diagnostics
// ============================================================================

export interface SyncDiagnostics {
  schemaVersion: number;
  changeLogTotal: number;
  changeLogUnflushed: number;
  deviceId: string;
}

/**
 * Get sync diagnostics for debugging purposes.
 * Returns schema version and change_log statistics.
 */
export async function getSyncDiagnostics(): Promise<SyncDiagnostics> {
  const db = await getSqliteDb();

  const versionRows = await db.select<{ version: number }[]>(
    `SELECT version FROM schema_version WHERE id = 1`
  );
  const schemaVersion = versionRows[0]?.version ?? 0;

  let changeLogTotal = 0;
  let changeLogUnflushed = 0;
  try {
    const totalRows = await db.select<{ count: number }[]>(
      `SELECT COUNT(*) as count FROM change_log`
    );
    changeLogTotal = totalRows[0]?.count ?? 0;

    const unflushedRows = await db.select<{ count: number }[]>(
      `SELECT COUNT(*) as count FROM change_log WHERE flushed = 0`
    );
    changeLogUnflushed = unflushedRows[0]?.count ?? 0;
  } catch {
    // change_log table may not exist if schema migration failed
  }

  return {
    schemaVersion,
    changeLogTotal,
    changeLogUnflushed,
    deviceId: getDeviceId(),
  };
}
