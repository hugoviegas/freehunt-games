import type { FreeGame } from '../types';

export const GOG_CATALOG_URL = 'https://catalog.gog.com/v1/catalog';

interface Money {
  amount?: string | number;
}

interface GogProduct {
  id?: string | number;
  title?: string;
  slug?: string;
  storeLink?: string;
  price?: { finalMoney?: Money; baseMoney?: Money };
}

export interface GogCatalogResponse {
  products?: GogProduct[];
}

/** Public catalog query: discounted products priced at exactly 0 (giveaways and 100% sales). */
export function buildCatalogUrl(country = 'US', locale = 'en-US', currency = 'USD'): string {
  const q = new URLSearchParams({
    limit: '48',
    order: 'desc:trending',
    productType: 'in:game,pack',
    price: 'between:0,0',
    discounted: 'eq:true',
    page: '1',
    countryCode: country,
    locale,
    currencyCode: currency,
  });
  return `${GOG_CATALOG_URL}?${q.toString()}`;
}

const num = (m?: Money): number => (m?.amount === undefined ? NaN : Number(m.amount));

/**
 * Keeps products now priced at 0 that had a real base price (so permanently free games are
 * excluded). Defensive about field shapes: GOG's catalog API is undocumented.
 */
export function parseFreeGames(json: GogCatalogResponse): FreeGame[] {
  const games: FreeGame[] = [];
  const seen = new Set<string>();
  for (const p of json.products ?? []) {
    if (p.id === undefined || !p.title || !p.slug || !/^[a-z0-9_]+$/i.test(p.slug)) continue;
    const id = String(p.id);
    if (seen.has(id)) continue;
    if (!(num(p.price?.finalMoney) === 0 && num(p.price?.baseMoney) > 0)) continue;
    seen.add(id);
    games.push({
      id,
      storeId: 'gog',
      title: p.title,
      url: p.storeLink ?? `https://www.gog.com/en/game/${p.slug}`,
      meta: { slug: p.slug },
    });
  }
  return games;
}

export async function fetchFreeGames(fetchImpl: typeof fetch = fetch): Promise<FreeGame[]> {
  const res = await fetchImpl(buildCatalogUrl());
  if (!res.ok) throw new Error(`GOG catalog request failed (${res.status})`);
  return parseFreeGames((await res.json()) as GogCatalogResponse);
}
