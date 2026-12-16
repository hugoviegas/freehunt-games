import type { AccountStatusSource, ClaimResult, FreeGame, StoreAdapter, StoreId } from './types';

/**
 * Builds a placeholder adapter used while a store integration is not written yet.
 * TODO(roadmap): each store replaces this with a real implementation.
 */
export function createStubAdapter(
  id: StoreId,
  name: string,
  accounts: AccountStatusSource,
): StoreAdapter {
  return {
    id,
    name,
    isLoggedIn: () => accounts.isConnected(id),
    // TODO: STUB - returns no games until the real lookup is implemented.
    checkFreeGames: async (): Promise<FreeGame[]> => [],
    // TODO: STUB - never claims anything in this stage.
    claim: async (game: FreeGame): Promise<ClaimResult> => ({
      game,
      status: 'not_implemented',
      message: `Claiming on ${name} is not implemented yet.`,
    }),
  };
}
