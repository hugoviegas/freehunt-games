import { migrate, SCHEMA_VERSION } from '../src/db/schema';
import {
  createAccountsRepo,
  createClaimHistoryRepo,
  createEventLogRepo,
  createSettingsRepo,
  DEFAULT_SETTINGS,
} from '../src/db/repositories';
import { createMemoryDb } from './helpers/memoryDb';

async function setup() {
  const db = createMemoryDb();
  await migrate(db);
  return db;
}

describe('migrations', () => {
  it('creates the schema and records the version', async () => {
    const db = await setup();
    const tables = await db.getAllAsync<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
    );
    expect(tables.map((t) => t.name)).toEqual(['claim_history', 'event_log', 'settings', 'store_accounts']);
    const v = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(v?.user_version).toBe(SCHEMA_VERSION);
  });

  it('upgrades a v1 database, keeping rows and adding needs_reconnect', async () => {
    const db = createMemoryDb();
    await db.execAsync(
      `CREATE TABLE store_accounts (store_id TEXT PRIMARY KEY NOT NULL, connected INTEGER NOT NULL DEFAULT 0, connected_at TEXT);
       INSERT INTO store_accounts VALUES ('epic', 1, '2026-01-01T00:00:00.000Z');
       PRAGMA user_version = 1;`,
    );
    await migrate(db);
    const accounts = await createAccountsRepo(db).list();
    expect(accounts).toEqual([
      { storeId: 'epic', connected: true, connectedAt: '2026-01-01T00:00:00.000Z', needsReconnect: false },
    ]);
  });

  it('is idempotent', async () => {
    const db = await setup();
    await expect(migrate(db)).resolves.toBeUndefined();
  });
});

describe('store accounts', () => {
  it('defaults to disconnected and toggles', async () => {
    const repo = createAccountsRepo(await setup());
    expect(await repo.isConnected('epic')).toBe(false);
    await repo.setConnected('epic', true, new Date('2026-01-01T00:00:00Z'));
    expect(await repo.isConnected('epic')).toBe(true);
    expect(await repo.list()).toEqual([
      { storeId: 'epic', connected: true, connectedAt: '2026-01-01T00:00:00.000Z', needsReconnect: false },
    ]);
    await repo.setConnected('epic', false);
    expect(await repo.isConnected('epic')).toBe(false);
  });

  it('flags expired sessions until the user reconnects', async () => {
    const repo = createAccountsRepo(await setup());
    await repo.setConnected('gog', true);
    await repo.markExpired('gog');
    expect(await repo.isConnected('gog')).toBe(false);
    expect((await repo.list())[0]).toMatchObject({ connected: false, needsReconnect: true });
    await repo.setConnected('gog', true);
    expect((await repo.list())[0]).toMatchObject({ connected: true, needsReconnect: false });
    await repo.markExpired('steam'); // works even without a prior row
    expect((await repo.list()).find((a) => a.storeId === 'steam')?.needsReconnect).toBe(true);
  });
});

describe('claim history', () => {
  it('stores and lists newest first', async () => {
    const repo = createClaimHistoryRepo(await setup());
    const base = { storeId: 'steam', gameId: 'a', title: 'A', url: null, status: 'claimed', message: null } as const;
    await repo.add({ ...base, claimedAt: '2026-01-01T00:00:00Z' });
    await repo.add({ ...base, gameId: 'b', title: 'B', claimedAt: '2026-02-01T00:00:00Z' });
    const list = await repo.list();
    expect(list.map((c) => c.title)).toEqual(['B', 'A']);
    expect(await repo.hasClaimed('steam', 'a')).toBe(true);
    expect(await repo.hasClaimed('gog', 'a')).toBe(false);
  });

  it('knows when the latest attempt failed recently', async () => {
    const repo = createClaimHistoryRepo(await setup());
    const base = { storeId: 'epic', gameId: 'g', title: 'G', url: null, message: null } as const;
    await repo.add({ ...base, status: 'failed', claimedAt: '2026-01-01T10:00:00.000Z' });
    expect(await repo.failedSince('epic', 'g', '2026-01-01T09:00:00.000Z')).toBe(true);
    expect(await repo.failedSince('epic', 'g', '2026-01-01T11:00:00.000Z')).toBe(false);
    await repo.add({ ...base, status: 'claimed', claimedAt: '2026-01-01T10:30:00.000Z' });
    expect(await repo.failedSince('epic', 'g', '2026-01-01T09:00:00.000Z')).toBe(false);
  });
});

describe('settings', () => {
  it('returns defaults, then persisted values', async () => {
    const repo = createSettingsRepo(await setup());
    expect(await repo.getAll()).toEqual(DEFAULT_SETTINGS);
    await repo.update({ checkIntervalHours: 12, notificationsEnabled: false });
    expect(await repo.getAll()).toEqual({ checkIntervalHours: 12, notificationsEnabled: false });
  });
});

describe('event log', () => {
  it('stores newest first, truncates long messages, prunes and clears', async () => {
    const repo = createEventLogRepo(await setup());
    await repo.add('info', 'epic', 'first', new Date('2026-01-01T00:00:00Z'));
    await repo.add('error', null, 'x'.repeat(2000));
    const list = await repo.list();
    expect(list.map((e) => e.level)).toEqual(['error', 'info']);
    expect(list[0].message).toHaveLength(500);
    expect(list[1]).toMatchObject({ storeId: 'epic', message: 'first' });
    for (let i = 0; i < 520; i++) await repo.add('info', null, `m${i}`);
    expect((await repo.list(1000)).length).toBeLessThanOrEqual(501);
    await repo.clear();
    expect(await repo.list()).toEqual([]);
  });
});
