import { createStubAdapter } from '../stubAdapter';
import type { AccountStatusSource, StoreAdapter } from '../types';

// TODO: replace the stub with a real Steam implementation (see roadmap in README).
export function createSteamAdapter(accounts: AccountStatusSource): StoreAdapter {
  return createStubAdapter('steam', 'Steam', accounts);
}
