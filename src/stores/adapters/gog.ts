import { fetchFreeGames } from '../gog/api';
import { buildGameUrl, GOG_CLAIM_SCRIPT } from '../gog/claimScript';
import type { AccountStatusSource, AdapterDeps, FreeGame, StoreAdapter } from '../types';
import { claimViaWebView } from '../webClaim';

export function createGogAdapter(accounts: AccountStatusSource, deps: AdapterDeps = {}): StoreAdapter {
  return {
    id: 'gog',
    name: 'GOG',
    isLoggedIn: () => accounts.isConnected('gog'),
    // Public catalog endpoint; works without a session and in background tasks.
    checkFreeGames: () => fetchFreeGames(deps.fetchImpl),
    claim: (game: FreeGame) =>
      claimViaWebView(deps, 'gog', 'GOG', game, () => ({
        url: buildGameUrl(game),
        script: GOG_CLAIM_SCRIPT,
        title: `Claiming ${game.title}`,
        timeoutMs: 180_000,
      })),
  };
}
