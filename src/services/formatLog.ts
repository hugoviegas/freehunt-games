import type { LogEvent } from '../db/repositories';

export function formatLog(events: LogEvent[]): string {
  return events
    .slice()
    .reverse()
    .map((e) => `${e.ts} ${e.level.toUpperCase()}${e.storeId ? ` [${e.storeId}]` : ''} ${e.message}`)
    .join('\n');
}
