import type { FreeGame } from '../types';

export const EPIC_PROMOTIONS_URL =
  'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions';

interface PromoWindow {
  startDate: string;
  endDate: string;
  discountSetting?: { discountPercentage?: number };
}

interface EpicElement {
  title?: string;
  id?: string;
  namespace?: string;
  productSlug?: string | null;
  urlSlug?: string | null;
  offerMappings?: { pageSlug?: string; pageType?: string }[] | null;
  catalogNs?: { mappings?: { pageSlug?: string; pageType?: string }[] | null } | null;
  promotions?: {
    promotionalOffers?: { promotionalOffers?: PromoWindow[] }[];
  } | null;
}

export interface EpicPromotionsResponse {
  data?: { Catalog?: { searchStore?: { elements?: EpicElement[] } } };
}

/** Builds the public promotions URL (no authentication needed). */
export function buildPromotionsUrl(locale = 'en-US', country = 'US'): string {
  return `${EPIC_PROMOTIONS_URL}?locale=${locale}&country=${country}&allowCountries=${country}`;
}

function pageSlug(el: EpicElement): string | undefined {
  const clean = (s?: string | null) => (s ? s.replace(/\/home$/, '') : undefined);
  return (
    clean(el.offerMappings?.find((m) => m.pageSlug)?.pageSlug) ??
    clean(el.catalogNs?.mappings?.find((m) => m.pageType === 'productHome')?.pageSlug) ??
    clean(el.productSlug) ??
    clean(el.urlSlug)
  );
}

/**
 * Extracts the games that are free *right now* (100% promotional discount, inside its window).
 * Games that are merely upcoming or permanently free-to-play are ignored.
 */
export function parseFreeGames(json: EpicPromotionsResponse, now: Date = new Date()): FreeGame[] {
  const elements = json.data?.Catalog?.searchStore?.elements ?? [];
  const games: FreeGame[] = [];
  for (const el of elements) {
    if (!el.id || !el.namespace || !el.title) continue;
    const windows = (el.promotions?.promotionalOffers ?? []).flatMap((o) => o.promotionalOffers ?? []);
    const active = windows.find(
      (w) =>
        w.discountSetting?.discountPercentage === 0 &&
        new Date(w.startDate) <= now &&
        now <= new Date(w.endDate),
    );
    if (!active) continue;
    const slug = pageSlug(el);
    games.push({
      id: el.id,
      storeId: 'epic',
      title: el.title,
      url: slug ? `https://store.epicgames.com/en-US/p/${slug}` : 'https://store.epicgames.com/en-US/free-games',
      endsAt: active.endDate,
      meta: { namespace: el.namespace, offerId: el.id },
    });
  }
  return games;
}

export async function fetchFreeGames(fetchImpl: typeof fetch = fetch, now = new Date()): Promise<FreeGame[]> {
  const res = await fetchImpl(buildPromotionsUrl());
  if (!res.ok) throw new Error(`Epic promotions request failed (${res.status})`);
  return parseFreeGames((await res.json()) as EpicPromotionsResponse, now);
}
