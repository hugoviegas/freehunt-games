import type { AdapterDeps, ClaimResult, FreeGame, StoreId, WebClaimOutcome, WebClaimRequest } from './types';

/** Parses the JSON string posted by an injected claim script. Never throws. */
export function parseOutcome(raw: string): WebClaimOutcome {
  try {
    const v = JSON.parse(raw) as Partial<WebClaimOutcome>;
    if (
      v.status === 'claimed' ||
      v.status === 'already_owned' ||
      v.status === 'login_required' ||
      v.status === 'failed' ||
      v.status === 'discovered'
    ) {
      return {
        status: v.status,
        message: typeof v.message === 'string' ? v.message : undefined,
        ...(v.status === 'discovered' ? { data: v.data } : {}),
      };
    }
  } catch {
    // fall through
  }
  return { status: 'failed', message: 'Unrecognized message from claim page.' };
}

/**
 * Shared claim flow for WebView-based adapters: runs the request, and maps the outcome
 * (including expired sessions and runner errors) to a ClaimResult.
 */
export async function claimViaWebView(
  deps: AdapterDeps,
  storeId: StoreId,
  storeName: string,
  game: FreeGame,
  buildRequest: () => WebClaimRequest,
): Promise<ClaimResult> {
  if (!deps.claimRunner) {
    return { game, status: 'requires_app', message: 'Open FreeHunt to claim this game.' };
  }
  let outcome: WebClaimOutcome;
  try {
    outcome = await deps.claimRunner.run({ ...buildRequest(), storeId });
  } catch (e) {
    return { game, status: 'failed', message: e instanceof Error ? e.message : String(e) };
  }
  if (outcome.status === 'login_required') {
    await deps.onSessionExpired?.(storeId);
    return { game, status: 'failed', message: `${storeName} session expired. Reconnect the store.` };
  }
  if (outcome.status === 'discovered') {
    return { game, status: 'failed', message: 'Unexpected discovery result while claiming.' };
  }
  return { game, status: outcome.status, message: outcome.message };
}
