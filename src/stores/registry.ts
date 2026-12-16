import { createEpicAdapter } from './adapters/epic';
import { createGogAdapter } from './adapters/gog';
import { createPrimeAdapter } from './adapters/prime';
import { createSteamAdapter } from './adapters/steam';
import type { AccountStatusSource, StoreAdapter, StoreId } from './types';

export const STORE_IDS: StoreId[] = ['epic', 'steam', 'gog', 'prime'];

export function createAdapters(accounts: AccountStatusSource): StoreAdapter[] {
  return [
    createEpicAdapter(accounts),
    createSteamAdapter(accounts),
    createGogAdapter(accounts),
    createPrimeAdapter(accounts),
  ];
}
