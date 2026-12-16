import * as SQLite from 'expo-sqlite';

import { migrate } from './schema';
import {
  createAccountsRepo,
  createClaimHistoryRepo,
  createEventLogRepo,
  createSettingsRepo,
} from './repositories';
import type { Database } from './types';

export * from './repositories';
export type { Database } from './types';

type BindParams = SQLite.SQLiteBindParams;

function wrap(raw: SQLite.SQLiteDatabase): Database {
  return {
    execAsync: (sql) => raw.execAsync(sql),
    runAsync: async (sql, params) => {
      const r = await raw.runAsync(sql, (params ?? []) as BindParams);
      return { lastInsertRowId: r.lastInsertRowId, changes: r.changes };
    },
    getAllAsync: <T>(sql: string, params?: unknown[]) =>
      raw.getAllAsync<T>(sql, (params ?? []) as BindParams),
    getFirstAsync: <T>(sql: string, params?: unknown[]) =>
      raw.getFirstAsync<T>(sql, (params ?? []) as BindParams),
  };
}

let dbPromise: Promise<Database> | null = null;

/** Opens (once) and migrates the on-device database. Safe to call from background tasks. */
export function getDatabase(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const raw = await SQLite.openDatabaseAsync('freehunt.db');
      const db = wrap(raw);
      await migrate(db);
      return db;
    })();
  }
  return dbPromise;
}

export function createRepos(db: Database) {
  return {
    accounts: createAccountsRepo(db),
    claims: createClaimHistoryRepo(db),
    events: createEventLogRepo(db),
    settings: createSettingsRepo(db),
  };
}

export type Repos = ReturnType<typeof createRepos>;

export async function getRepos(): Promise<Repos> {
  return createRepos(await getDatabase());
}
