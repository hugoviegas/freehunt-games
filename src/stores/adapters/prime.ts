import { createStubAdapter } from '../stubAdapter';
import type { AccountStatusSource, StoreAdapter } from '../types';

// TODO: replace the stub with a real Prime Gaming implementation (see roadmap in README).
export function createPrimeAdapter(accounts: AccountStatusSource): StoreAdapter {
  return createStubAdapter('prime', 'Prime Gaming', accounts);
}
