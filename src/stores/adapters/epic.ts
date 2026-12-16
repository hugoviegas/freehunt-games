import { createStubAdapter } from '../stubAdapter';
import type { AccountStatusSource, StoreAdapter } from '../types';

// TODO: replace the stub with a real Epic Games implementation (see roadmap in README).
export function createEpicAdapter(accounts: AccountStatusSource): StoreAdapter {
  return createStubAdapter('epic', 'Epic Games', accounts);
}
