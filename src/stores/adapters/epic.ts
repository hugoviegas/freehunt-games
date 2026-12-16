import { fetchFreeGames } from '../epic/api';
import { buildPurchaseUrl, EPIC_CLAIM_SCRIPT } from '../epic/claimScript';
import type { AccountStatusSource, AdapterDeps, FreeGame, StoreAdapter } from '../types';
import { claimViaWebView } from '../webClaim';

export function createEpicAdapter(accounts: AccountStatusSource, deps: AdapterDeps = {}): StoreAdapter {
  return {
    id: 'epic',
    name: 'Epic Games',
    isLoggedIn: () => accounts.isConnected('epic'),
    // Public endpoint, works without a session and in background tasks.
    checkFreeGames: () => fetchFreeGames(deps.fetchImpl, deps.now?.()),
    claim: (game: FreeGame) =>
      claimViaWebView(deps, 'epic', 'Epic Games', game, () => ({
        url: buildPurchaseUrl(game),
        script: EPIC_CLAIM_SCRIPT,
        title: `Claiming ${game.title}`,
        timeoutMs: 180_000,
      })),
  };
}
