import { createStubAdapter } from '../stubAdapter';
import type { AccountStatusSource, StoreAdapter } from '../types';

// TODO: replace the stub with a real GOG implementation (see roadmap in README).
export function createGogAdapter(accounts: AccountStatusSource): StoreAdapter {
  return createStubAdapter('gog', 'GOG', accounts);
}
