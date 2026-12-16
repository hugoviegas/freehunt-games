import { fetchFreeGames } from '../steam/api';
import { buildAppUrl, STEAM_CLAIM_SCRIPT } from '../steam/claimScript';
import type { AccountStatusSource, AdapterDeps, FreeGame, StoreAdapter } from '../types';
import { claimViaWebView } from '../webClaim';

export function createSteamAdapter(accounts: AccountStatusSource, deps: AdapterDeps = {}): StoreAdapter {
  return {
    id: 'steam',
    name: 'Steam',
    isLoggedIn: () => accounts.isConnected('steam'),
    // Public storefront endpoint; works without a session and in background tasks.
    checkFreeGames: () => fetchFreeGames(deps.fetchImpl, deps.now?.()),
    claim: (game: FreeGame) =>
      claimViaWebView(deps, 'steam', 'Steam', game, () => ({
        url: buildAppUrl(game),
        script: STEAM_CLAIM_SCRIPT,
        title: `Claiming ${game.title}`,
        timeoutMs: 180_000,
      })),
  };
}
