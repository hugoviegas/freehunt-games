import type { ClaimStatus, StoreId } from '../stores/types';
import type { Database } from './types';

/* ---------- store_accounts ---------- */

export interface StoreAccount {
  storeId: StoreId;
  connected: boolean;
  connectedAt: string | null;
  /** True when the store reported an expired session and the user must sign in again. */
  needsReconnect: boolean;
}

interface AccountRow {
  store_id: StoreId;
  connected: number;
  connected_at: string | null;
  needs_reconnect: number;
}

const toAccount = (r: AccountRow): StoreAccount => ({
  storeId: r.store_id,
  connected: r.connected === 1,
  connectedAt: r.connected_at,
  needsReconnect: r.needs_reconnect === 1,
});

export function createAccountsRepo(db: Database) {
  return {
    async setConnected(storeId: StoreId, connected: boolean, now = new Date()): Promise<void> {
      await db.runAsync(
        `INSERT INTO store_accounts (store_id, connected, connected_at, needs_reconnect) VALUES (?, ?, ?, 0)
         ON CONFLICT(store_id) DO UPDATE SET connected = excluded.connected,
           connected_at = excluded.connected_at, needs_reconnect = 0`,
        [storeId, connected ? 1 : 0, connected ? now.toISOString() : null],
      );
    },
    /** Marks the session as expired: disconnected, but flagged so the UI asks to reconnect. */
    async markExpired(storeId: StoreId): Promise<void> {
      await db.runAsync(
        `INSERT INTO store_accounts (store_id, connected, connected_at, needs_reconnect) VALUES (?, 0, NULL, 1)
         ON CONFLICT(store_id) DO UPDATE SET connected = 0, connected_at = NULL, needs_reconnect = 1`,
        [storeId],
      );
    },
    async isConnected(storeId: StoreId): Promise<boolean> {
      const row = await db.getFirstAsync<AccountRow>(
        'SELECT * FROM store_accounts WHERE store_id = ?',
        [storeId],
      );
      return row?.connected === 1;
    },
    async list(): Promise<StoreAccount[]> {
      const rows = await db.getAllAsync<AccountRow>('SELECT * FROM store_accounts');
      return rows.map(toAccount);
    },
  };
}

/* ---------- claim_history ---------- */

export interface ClaimRecord {
  id: number;
  storeId: StoreId;
  gameId: string;
  title: string;
  url: string | null;
  status: ClaimStatus;
  message: string | null;
  claimedAt: string;
}

export type NewClaimRecord = Omit<ClaimRecord, 'id' | 'claimedAt'> & { claimedAt?: string };

interface ClaimRow {
  id: number;
  store_id: StoreId;
  game_id: string;
  title: string;
  url: string | null;
  status: ClaimStatus;
  message: string | null;
  claimed_at: string;
}

const toClaim = (r: ClaimRow): ClaimRecord => ({
  id: r.id,
  storeId: r.store_id,
  gameId: r.game_id,
  title: r.title,
  url: r.url,
  status: r.status,
  message: r.message,
  claimedAt: r.claimed_at,
});

export function createClaimHistoryRepo(db: Database) {
  return {
    async add(record: NewClaimRecord): Promise<number> {
      const res = await db.runAsync(
        `INSERT INTO claim_history (store_id, game_id, title, url, status, message, claimed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          record.storeId,
          record.gameId,
          record.title,
          record.url,
          record.status,
          record.message,
          record.claimedAt ?? new Date().toISOString(),
        ],
      );
      return res.lastInsertRowId;
    },
    async list(limit = 100): Promise<ClaimRecord[]> {
      const rows = await db.getAllAsync<ClaimRow>(
        'SELECT * FROM claim_history ORDER BY claimed_at DESC, id DESC LIMIT ?',
        [limit],
      );
      return rows.map(toClaim);
    },
    /** True if the latest attempt for this game failed at or after `since` (ISO string). */
    async failedSince(storeId: StoreId, gameId: string, since: string): Promise<boolean> {
      const row = await db.getFirstAsync<{ status: ClaimStatus; claimed_at: string }>(
        'SELECT status, claimed_at FROM claim_history WHERE store_id = ? AND game_id = ? ORDER BY claimed_at DESC, id DESC LIMIT 1',
        [storeId, gameId],
      );
      return row !== null && row.status === 'failed' && row.claimed_at >= since;
    },
    async hasClaimed(storeId: StoreId, gameId: string): Promise<boolean> {
      const row = await db.getFirstAsync<{ id: number }>(
        `SELECT id FROM claim_history WHERE store_id = ? AND game_id = ? AND status IN ('claimed','already_owned') LIMIT 1`,
        [storeId, gameId],
      );
      return row !== null;
    },
  };
}

/* ---------- settings ---------- */

export interface AppSettings {
  checkIntervalHours: number;
  notificationsEnabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  checkIntervalHours: 6,
  notificationsEnabled: true,
};

export const LAST_CHECK_KEY = 'lastCheckAt';

export function createSettingsRepo(db: Database) {
  async function get(key: string): Promise<string | null> {
    const row = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM settings WHERE key = ?',
      [key],
    );
    return row?.value ?? null;
  }
  async function set(key: string, value: string): Promise<void> {
    await db.runAsync(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
    );
  }
  return {
    get,
    set,
    async getAll(): Promise<AppSettings> {
      const hours = Number(await get('checkIntervalHours'));
      const notifications = await get('notificationsEnabled');
      return {
        checkIntervalHours:
          Number.isFinite(hours) && hours > 0 ? hours : DEFAULT_SETTINGS.checkIntervalHours,
        notificationsEnabled:
          notifications === null
            ? DEFAULT_SETTINGS.notificationsEnabled
            : notifications === 'true',
      };
    },
    async update(patch: Partial<AppSettings>): Promise<void> {
      if (patch.checkIntervalHours !== undefined) {
        await set('checkIntervalHours', String(patch.checkIntervalHours));
      }
      if (patch.notificationsEnabled !== undefined) {
        await set('notificationsEnabled', String(patch.notificationsEnabled));
      }
    },
  };
}

/* ---------- event_log (diagnostics) ---------- */

export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEvent {
  id: number;
  ts: string;
  level: LogLevel;
  storeId: StoreId | null;
  message: string;
}

const MAX_LOG_ROWS = 500;
const MAX_MESSAGE_LENGTH = 500;

export function createEventLogRepo(db: Database) {
  return {
    async add(level: LogLevel, storeId: StoreId | null, message: string, now = new Date()): Promise<void> {
      await db.runAsync('INSERT INTO event_log (ts, level, store_id, message) VALUES (?, ?, ?, ?)', [
        now.toISOString(),
        level,
        storeId,
        message.slice(0, MAX_MESSAGE_LENGTH),
      ]);
      // Keep the table small: drop everything but the newest rows.
      await db.runAsync('DELETE FROM event_log WHERE id <= (SELECT MAX(id) FROM event_log) - ?', [MAX_LOG_ROWS]);
    },
    async list(limit = 200): Promise<LogEvent[]> {
      const rows = await db.getAllAsync<{
        id: number;
        ts: string;
        level: LogLevel;
        store_id: StoreId | null;
        message: string;
      }>('SELECT * FROM event_log ORDER BY id DESC LIMIT ?', [limit]);
      return rows.map((r) => ({ id: r.id, ts: r.ts, level: r.level, storeId: r.store_id, message: r.message }));
    },
    async clear(): Promise<void> {
      await db.runAsync('DELETE FROM event_log');
    },
  };
}
