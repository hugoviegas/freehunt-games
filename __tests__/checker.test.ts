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

  it('does not retry a game whose claim failed recently, and does not log it twice', async () => {
    const repos = await setup();
    const claim = jest.fn(async (g: FreeGame) => ({ game: g, status: 'failed' as const, message: 'nope' }));
    const adapters = [fakeAdapter({ claim })];
    await runCheck({ repos, notify: jest.fn(), adapters });
    await runCheck({ repos, notify: jest.fn(), adapters });
    expect(claim).toHaveBeenCalledTimes(1);
    expect(await repos.claims.list()).toHaveLength(1);
    // a day later it is tried again
    await runCheck({ repos, notify: jest.fn(), adapters, now: () => new Date(Date.now() + 24 * 3600 * 1000) });
    expect(claim).toHaveBeenCalledTimes(2);
  });

  it('stops claiming the remaining games once the session expires', async () => {
    const repos = await setup();
    let loggedIn = true;
    const claim = jest.fn(async (g: FreeGame) => {
      loggedIn = false; // simulates onSessionExpired
      return { game: g, status: 'failed' as const, message: 'expired' };
    });
    const two = [game, { ...game, id: 'g2', title: 'Second' }];
    await runCheck({
      repos,
      notify: jest.fn(),
      adapters: [fakeAdapter({ isLoggedIn: async () => loggedIn, checkFreeGames: async () => two, claim })],
    });
    expect(claim).toHaveBeenCalledTimes(1);
  });

  it('writes diagnostics and survives a failing log sink', async () => {
    const repos = await setup();
    const log = jest.fn().mockRejectedValue(new Error('log broke'));
    const s = await runCheck({ repos, notify: jest.fn(), log, adapters: [fakeAdapter()] });
    expect(s.results).toHaveLength(1);
    expect(log).toHaveBeenCalled();
    expect(log.mock.calls.map((c) => c[2]).join('\n')).toContain('Free Game: claimed');
  });
});
