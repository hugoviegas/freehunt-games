import type { FreeGame } from '../types';

export const PRIME_HOME_URL = 'https://gaming.amazon.com/home';

const PRIME_URL = /^https:\/\/gaming\.amazon\.com\/[^\s"'<>]*$/;
const SAFE_ID = /^[A-Za-z0-9._:-]{1,128}$/;

/**
 * Validates the offers scraped by the discovery script. The page content is untrusted, so only
 * well-formed items pointing at gaming.amazon.com over https are kept.
 */
export function parseDiscovered(data: unknown): FreeGame[] {
  if (!Array.isArray(data)) return [];
  const games: FreeGame[] = [];
  const seen = new Set<string>();
  for (const raw of data) {
    const it = raw as { id?: unknown; title?: unknown; url?: unknown } | null;
    if (!it || typeof it.id !== 'string' || typeof it.title !== 'string' || typeof it.url !== 'string') continue;
    const title = it.title.trim().slice(0, 200);
    if (!SAFE_ID.test(it.id) || !title || !PRIME_URL.test(it.url) || seen.has(it.id)) continue;
    seen.add(it.id);
    games.push({ id: it.id, storeId: 'prime', title, url: it.url });
  }
  return games;
}

export function buildOfferUrl(game: FreeGame): string {
  if (!PRIME_URL.test(game.url)) throw new Error('Prime Gaming offer has an unexpected URL');
  return game.url;
}
