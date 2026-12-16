import { LAST_CHECK_KEY, type Repos } from '../db';
import { createAdapters } from '../stores/registry';
import type { AdapterDeps, ClaimResult, FreeGame, StoreAdapter } from '../stores/types';

export interface CheckSummary {
  /** Number of connected stores that were checked. */
  checkedStores: number;
  /** Free games found across stores. */
  gamesFound: number;
  /** Claim attempts that were recorded in history. */
  results: ClaimResult[];
  /** Games found that could not be claimed in the background (need the app open). */
  pending: FreeGame[];
  errors: { storeId: string; message: string }[];
}

export interface CheckDeps {
  repos: Pick<Repos, 'claims' | 'settings'>;
  adapters: StoreAdapter[];
  notify: (title: string, body: string) => Promise<void>;
  now?: () => Date;
}

/**
 * Runs one verification pass over every connected store.
 * In this stage adapters are stubs, so nothing is claimed; the flow is real.
 */
export async function runCheck(deps: CheckDeps): Promise<CheckSummary> {
  const { repos, adapters, notify } = deps;
  const summary: CheckSummary = { checkedStores: 0, gamesFound: 0, results: [], pending: [], errors: [] };

  for (const adapter of adapters) {
    try {
      if (!(await adapter.isLoggedIn())) continue;
      summary.checkedStores++;
      const games = await adapter.checkFreeGames();
      summary.gamesFound += games.length;
      for (const game of games) {
        if (await repos.claims.hasClaimed(game.storeId, game.id)) continue;
        const result = await adapter.claim(game);
        if (result.status === 'not_implemented') continue;
        if (result.status === 'requires_app') {
          summary.pending.push(game);
          continue;
        }
        await repos.claims.add({
          storeId: game.storeId,
          gameId: game.id,
          title: game.title,
          url: game.url,
          status: result.status,
          message: result.message ?? null,
        });
        summary.results.push(result);
      }
    } catch (e) {
      summary.errors.push({ storeId: adapter.id, message: e instanceof Error ? e.message : String(e) });
    }
  }

  await repos.settings.set(LAST_CHECK_KEY, (deps.now?.() ?? new Date()).toISOString());

  const claimed = summary.results.filter((r) => r.status === 'claimed');
  if (claimed.length > 0 && (await repos.settings.getAll()).notificationsEnabled) {
    await notify(
      'New free games claimed',
      claimed.map((r) => r.game.title).join(', '),
    );
  }

  // Background runs can't claim; tell the user once per game that the app needs opening.
  if (summary.pending.length > 0 && (await repos.settings.getAll()).notificationsEnabled) {
    const seen = new Set<string>(JSON.parse((await repos.settings.get(PENDING_NOTIFIED_KEY)) ?? '[]'));
    const fresh = summary.pending.filter((g) => !seen.has(`${g.storeId}:${g.id}`));
    if (fresh.length > 0) {
      await notify('Free games available', `Open FreeHunt to claim: ${fresh.map((g) => g.title).join(', ')}`);
      fresh.forEach((g) => seen.add(`${g.storeId}:${g.id}`));
      await repos.settings.set(PENDING_NOTIFIED_KEY, JSON.stringify([...seen].slice(-200)));
    }
  }
  return summary;
}

const PENDING_NOTIFIED_KEY = 'pendingNotified';

/** Wires runCheck to the real database, adapters and notifications. */
export async function runCheckWithDefaults(deps: Pick<AdapterDeps, 'claimRunner'> = {}): Promise<CheckSummary> {
  const { getRepos } = await import('../db');
  const { sendLocalNotification } = await import('./notifications');
  const repos = await getRepos();
  return runCheck({
    repos,
    adapters: createAdapters(repos.accounts, {
      claimRunner: deps.claimRunner,
      onSessionExpired: (id) => repos.accounts.setConnected(id, false),
    }),
    notify: sendLocalNotification,
  });
}
