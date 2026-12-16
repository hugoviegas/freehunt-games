import { createAdapters, STORE_IDS } from '../src/stores/registry';
import { detectLoginComplete, isLoginPage, LOGIN_CONFIG } from '../src/stores/loginConfig';
import type { AccountStatusSource, FreeGame, StoreAdapter } from '../src/stores/types';

const accounts = (connected: string[]): AccountStatusSource => ({
  isConnected: async (id) => connected.includes(id),
});

describe('store adapters', () => {
  const adapters = createAdapters(accounts(['epic']));

  it('provides one adapter per store with the common interface', () => {
    expect(adapters.map((a) => a.id)).toEqual(STORE_IDS);
    for (const a of adapters as StoreAdapter[]) {
      expect(typeof a.name).toBe('string');
      expect(typeof a.isLoggedIn).toBe('function');
      expect(typeof a.checkFreeGames).toBe('function');
      expect(typeof a.claim).toBe('function');
    }
  });

  it('reports login state from the account source', async () => {
    const states = await Promise.all(adapters.map((a) => a.isLoggedIn()));
    expect(states).toEqual([true, false, false, false]);
  });

  it('returns no games and does not claim anything yet (stub stores)', async () => {
    for (const a of adapters.filter((x) => x.id === 'gog' || x.id === 'prime')) {
      expect(await a.checkFreeGames()).toEqual([]);
      const game: FreeGame = { id: '1', storeId: a.id, title: 'T', url: 'https://example.com' };
      const res = await a.claim(game);
      expect(res.status).toBe('not_implemented');
    }
  });
});

describe('login detection', () => {
  it('opens only official https login URLs', () => {
    for (const cfg of Object.values(LOGIN_CONFIG)) expect(cfg.loginUrl.startsWith('https://')).toBe(true);
  });

  it('is complete only after a login page was seen and a success URL is reached', () => {
    expect(isLoginPage('epic', 'https://www.epicgames.com/id/login?x=1')).toBe(true);
    expect(detectLoginComplete('epic', 'https://www.epicgames.com/id/login', true)).toBe(false);
    expect(detectLoginComplete('epic', 'https://store.epicgames.com/en-US/', false)).toBe(false);
    expect(detectLoginComplete('epic', 'https://store.epicgames.com/en-US/', true)).toBe(true);
    expect(detectLoginComplete('steam', 'https://store.steampowered.com/login/', true)).toBe(false);
    expect(detectLoginComplete('steam', 'https://store.steampowered.com/', true)).toBe(true);
    expect(detectLoginComplete('prime', 'https://www.amazon.com/ap/signin', true)).toBe(false);
    expect(detectLoginComplete('prime', 'https://gaming.amazon.com/home', true)).toBe(true);
  });
});
