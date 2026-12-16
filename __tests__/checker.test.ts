import { runCheck } from '../src/services/checker';
import { migrate } from '../src/db/schema';
import { createClaimHistoryRepo, createSettingsRepo } from '../src/db/repositories';
import type { FreeGame, StoreAdapter } from '../src/stores/types';
import { createMemoryDb } from './helpers/memoryDb';

const game: FreeGame = { id: 'g1', storeId: 'epic', title: 'Free Game', url: 'https://example.com' };

function fakeAdapter(over: Partial<StoreAdapter> = {}): StoreAdapter {
  return {
    id: 'epic',
    name: 'Epic Games',
    isLoggedIn: async () => true,
    checkFreeGames: async () => [game],
    claim: async (g) => ({ game: g, status: 'claimed' }),
    ...over,
  };
}

async function setup() {
  const db = createMemoryDb();
  await migrate(db);
  return { claims: createClaimHistoryRepo(db), settings: createSettingsRepo(db) };
}

describe('runCheck', () => {
  it('skips disconnected stores', async () => {
    const repos = await setup();
    const notify = jest.fn();
    const s = await runCheck({ repos, notify, adapters: [fakeAdapter({ isLoggedIn: async () => false })] });
    expect(s.checkedStores).toBe(0);
    expect(notify).not.toHaveBeenCalled();
  });

  it('records claims, notifies once and does not re-claim', async () => {
    const repos = await setup();
    const notify = jest.fn().mockResolvedValue(undefined);
    const adapters = [fakeAdapter()];
    const first = await runCheck({ repos, notify, adapters });
    expect(first.results).toHaveLength(1);
    expect(await repos.claims.list()).toHaveLength(1);
    expect(notify).toHaveBeenCalledTimes(1);
    const second = await runCheck({ repos, notify, adapters });
    expect(second.results).toHaveLength(0);
    expect(await repos.settings.get('lastCheckAt')).not.toBeNull();
  });

  it('does not notify when notifications are off, and collects adapter errors', async () => {
    const repos = await setup();
    await repos.settings.update({ notificationsEnabled: false });
    const notify = jest.fn();
    const s = await runCheck({
      repos,
      notify,
      adapters: [fakeAdapter(), fakeAdapter({ id: 'gog', checkFreeGames: async () => { throw new Error('boom'); } })],
    });
    expect(notify).not.toHaveBeenCalled();
    expect(s.errors).toEqual([{ storeId: 'gog', message: 'boom' }]);
  });

  it('ignores not_implemented claims', async () => {
    const repos = await setup();
    const s = await runCheck({
      repos,
      notify: jest.fn(),
      adapters: [fakeAdapter({ claim: async (g) => ({ game: g, status: 'not_implemented' }) })],
    });
    expect(s.gamesFound).toBe(1);
    expect(await repos.claims.list()).toHaveLength(0);
  });

  it('notifies once about games that need the app open', async () => {
    const repos = await setup();
    const notify = jest.fn().mockResolvedValue(undefined);
    const adapters = [fakeAdapter({ claim: async (g) => ({ game: g, status: 'requires_app' }) })];
    const s = await runCheck({ repos, notify, adapters });
    expect(s.pending).toHaveLength(1);
    expect(await repos.claims.list()).toHaveLength(0);
    await runCheck({ repos, notify, adapters });
    expect(notify).toHaveBeenCalledTimes(1);
  });
});
