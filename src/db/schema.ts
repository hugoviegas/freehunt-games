import type { Database } from './types';

const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS store_accounts (
    store_id TEXT PRIMARY KEY NOT NULL,
    connected INTEGER NOT NULL DEFAULT 0,
    connected_at TEXT
  );
  CREATE TABLE IF NOT EXISTS claim_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    title TEXT NOT NULL,
    url TEXT,
    status TEXT NOT NULL,
    message TEXT,
    claimed_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_claim_history_claimed_at ON claim_history (claimed_at DESC);
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  // v2: remember that a store's session expired so the UI can ask the user to reconnect
  `ALTER TABLE store_accounts ADD COLUMN needs_reconnect INTEGER NOT NULL DEFAULT 0;`,
  // v3: on-device diagnostics log (no secrets, URLs stored without query strings)
  `
  CREATE TABLE IF NOT EXISTS event_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL,
    level TEXT NOT NULL,
    store_id TEXT,
    message TEXT NOT NULL
  );
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/** Applies pending migrations, tracked through `PRAGMA user_version`. */
export async function migrate(db: Database): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let v = current; v < MIGRATIONS.length; v++) {
    await db.execAsync(MIGRATIONS[v]);
    await db.execAsync(`PRAGMA user_version = ${v + 1}`);
  }
}
