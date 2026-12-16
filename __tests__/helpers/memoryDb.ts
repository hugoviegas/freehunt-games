import { DatabaseSync } from 'node:sqlite';

import type { Database } from '../../src/db/types';

/** In-memory SQLite (Node's built-in) exposing the same async API the app uses. */
export function createMemoryDb(): Database {
  const raw = new DatabaseSync(':memory:');
  type Param = string | number | null;
  const p = (params?: unknown[]) => (params ?? []) as Param[];
  return {
    async execAsync(sql) {
      raw.exec(sql);
    },
    async runAsync(sql, params) {
      const r = raw.prepare(sql).run(...p(params));
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    async getAllAsync<T>(sql: string, params?: unknown[]) {
      return raw.prepare(sql).all(...p(params)) as T[];
    },
    async getFirstAsync<T>(sql: string, params?: unknown[]) {
      return (raw.prepare(sql).get(...p(params)) as T | undefined) ?? null;
    },
  };
}
