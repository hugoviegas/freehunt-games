import { buildOfferUrl, parseDiscovered, PRIME_HOME_URL } from '../prime/api';
import { PRIME_CLAIM_SCRIPT, PRIME_DISCOVER_SCRIPT } from '../prime/scripts';
import type { AccountStatusSource, AdapterDeps, FreeGame, StoreAdapter } from '../types';
import { claimViaWebView } from '../webClaim';

export function createPrimeAdapter(accounts: AccountStatusSource, deps: AdapterDeps = {}): StoreAdapter {
  return {
    id: 'prime',
    name: 'Prime Gaming',
    isLoggedIn: () => accounts.isConnected('prime'),
    /**
     * Prime has no public offers API, so discovery reads the signed-in page through the hidden
     * WebView runner. Without the app open (background tasks) it returns no games.
     */
    async checkFreeGames(): Promise<FreeGame[]> {
      if (!deps.claimRunner) return [];
      const outcome = await deps.claimRunner.run({
        url: PRIME_HOME_URL,
        script: PRIME_DISCOVER_SCRIPT,
        title: 'Checking Prime Gaming',
        timeoutMs: 60_000,
        hidden: true,
        storeId: 'prime',
      });
      if (outcome.status === 'login_required') {
        await deps.onSessionExpired?.('prime');
        return [];
      }
      if (outcome.status !== 'discovered') {
        throw new Error(outcome.message ?? 'Prime Gaming discovery failed');
      }
      return parseDiscovered(outcome.data);
    },
    claim: (game: FreeGame) =>
      claimViaWebView(deps, 'prime', 'Prime Gaming', game, () => ({
        url: buildOfferUrl(game),
        script: PRIME_CLAIM_SCRIPT,
        title: `Claiming ${game.title}`,
        timeoutMs: 120_000,
      })),
  };
}
