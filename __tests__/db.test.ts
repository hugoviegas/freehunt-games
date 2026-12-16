import { migrate, SCHEMA_VERSION } from '../src/db/schema';
import {
  createAccountsRepo,
  createClaimHistoryRepo,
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
    expect(tables.map((t) => t.name)).toEqual(['claim_history', 'settings', 'store_accounts']);
    const v = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(v?.user_version).toBe(SCHEMA_VERSION);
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
      { storeId: 'epic', connected: true, connectedAt: '2026-01-01T00:00:00.000Z' },
    ]);
    await repo.setConnected('epic', false);
    expect(await repo.isConnected('epic')).toBe(false);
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
});

describe('settings', () => {
  it('returns defaults, then persisted values', async () => {
    const repo = createSettingsRepo(await setup());
    expect(await repo.getAll()).toEqual(DEFAULT_SETTINGS);
    await repo.update({ checkIntervalHours: 12, notificationsEnabled: false });
    expect(await repo.getAll()).toEqual({ checkIntervalHours: 12, notificationsEnabled: false });
  });
});
