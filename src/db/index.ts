import * as SQLite from 'expo-sqlite';

import { migrate } from './schema';
import {
  createAccountsRepo,
  createClaimHistoryRepo,
  createSettingsRepo,
} from './repositories';
import type { Database } from './types';

export * from './repositories';
export type { Database } from './types';

let dbPromise: Promise<Database> | null = null;

/** Opens (once) and migrates the on-device database. Safe to call from background tasks. */
export function getDatabase(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('freehunt.db');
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
    settings: createSettingsRepo(db),
  };
}

export type Repos = ReturnType<typeof createRepos>;

export async function getRepos(): Promise<Repos> {
  return createRepos(await getDatabase());
}
