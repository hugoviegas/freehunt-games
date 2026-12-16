import { getRepos, type LogLevel } from '../db';
import type { StoreId } from '../stores/types';

/** Writes a diagnostics entry; logging must never break the app. */
export async function logEvent(level: LogLevel, storeId: StoreId | null, message: string): Promise<void> {
  try {
    await (await getRepos()).events.add(level, storeId, message);
  } catch {
    // ignore
  }
}
