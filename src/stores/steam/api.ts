import type { FreeGame } from '../types';

export const STEAM_FEATURED_URL = 'https://store.steampowered.com/api/featuredcategories';

interface SteamItem {
  id?: number;
  name?: string;
  discounted?: boolean;
  discount_percent?: number;
  original_price?: number | null;
  final_price?: number;
  /** Unix seconds. */
  discount_expiration?: number | null;
}

export type SteamFeaturedResponse = Record<string, unknown>;

export function buildFeaturedUrl(country = 'us', language = 'english'): string {
  return `${STEAM_FEATURED_URL}?cc=${country}&l=${language}`;
}

/**
 * Finds "free to keep" promotions: items whose discount is 100% and whose price dropped to 0
 * from a real price. Looks through every featured category (specials, top sellers, ...).
 * Free-to-play games (original price 0) are ignored: there is nothing to claim.
 * LIMITATION: only promotions Steam features on its storefront appear here.
 */
export function parseFreeGames(json: SteamFeaturedResponse, now: Date = new Date()): FreeGame[] {
  const seen = new Set<number>();
  const games: FreeGame[] = [];
  for (const group of Object.values(json)) {
    const items = (group as { items?: SteamItem[] } | null)?.items;
    if (!Array.isArray(items)) continue;
    for (const it of items) {
      if (typeof it.id !== 'number' || !it.name || seen.has(it.id)) continue;
      const free = it.discount_percent === 100 && it.final_price === 0 && (it.original_price ?? 0) > 0;
      if (!free) continue;
      if (it.discount_expiration && it.discount_expiration * 1000 < now.getTime()) continue;
      seen.add(it.id);
      games.push({
        id: String(it.id),
        storeId: 'steam',
        title: it.name,
        url: `https://store.steampowered.com/app/${it.id}/`,
        endsAt: it.discount_expiration ? new Date(it.discount_expiration * 1000).toISOString() : undefined,
        meta: { appId: String(it.id) },
      });
    }
  }
  return games;
}

export async function fetchFreeGames(fetchImpl: typeof fetch = fetch, now = new Date()): Promise<FreeGame[]> {
  const res = await fetchImpl(buildFeaturedUrl());
  if (!res.ok) throw new Error(`Steam featured request failed (${res.status})`);
  return parseFreeGames((await res.json()) as SteamFeaturedResponse, now);
}
