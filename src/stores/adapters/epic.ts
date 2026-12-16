import { fetchFreeGames } from '../epic/api';
import { buildPurchaseUrl, EPIC_CLAIM_SCRIPT } from '../epic/claimScript';
import type {
  AccountStatusSource,
  AdapterDeps,
  ClaimResult,
  FreeGame,
  StoreAdapter,
} from '../types';

export function createEpicAdapter(accounts: AccountStatusSource, deps: AdapterDeps = {}): StoreAdapter {
  return {
    id: 'epic',
    name: 'Epic Games',
    isLoggedIn: () => accounts.isConnected('epic'),
    // Public endpoint, works without a session and in background tasks.
    checkFreeGames: () => fetchFreeGames(deps.fetchImpl, deps.now?.()),
    async claim(game: FreeGame): Promise<ClaimResult> {
      if (!deps.claimRunner) {
        return { game, status: 'requires_app', message: 'Open FreeHunt to claim this game.' };
      }
      let outcome;
      try {
        outcome = await deps.claimRunner.run({
          url: buildPurchaseUrl(game),
          script: EPIC_CLAIM_SCRIPT,
          title: `Claiming ${game.title}`,
          timeoutMs: 180_000,
        });
      } catch (e) {
        return { game, status: 'failed', message: e instanceof Error ? e.message : String(e) };
      }
      if (outcome.status === 'login_required') {
        await deps.onSessionExpired?.('epic');
        return { game, status: 'failed', message: 'Epic session expired. Reconnect the store.' };
      }
      return { game, status: outcome.status, message: outcome.message };
    },
  };
}
