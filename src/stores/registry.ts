import { createEpicAdapter } from './adapters/epic';
import { createGogAdapter } from './adapters/gog';
import { createPrimeAdapter } from './adapters/prime';
import { createSteamAdapter } from './adapters/steam';
import type { AccountStatusSource, AdapterDeps, StoreAdapter, StoreId } from './types';

export const STORE_IDS: StoreId[] = ['epic', 'steam', 'gog', 'prime'];

export function createAdapters(accounts: AccountStatusSource, deps: AdapterDeps = {}): StoreAdapter[] {
  return [
    createEpicAdapter(accounts, deps),
    createSteamAdapter(accounts, deps),
    createGogAdapter(accounts, deps),
    createPrimeAdapter(accounts, deps),
  ];
}
