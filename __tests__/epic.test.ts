import { createEpicAdapter } from '../src/stores/adapters/epic';
import { buildPromotionsUrl, fetchFreeGames, parseFreeGames, type EpicPromotionsResponse } from '../src/stores/epic/api';
import { buildPurchaseUrl, EPIC_CLAIM_SCRIPT } from '../src/stores/epic/claimScript';
import { parseOutcome } from '../src/stores/webClaim';
import type { FreeGame, WebClaimRunner } from '../src/stores/types';

const NOW = new Date('2026-06-10T12:00:00Z');

const fixture: EpicPromotionsResponse = {
  data: {
    Catalog: {
      searchStore: {
        elements: [
          {
            title: 'Free Now',
            id: 'offer1',
            namespace: 'ns1',
            offerMappings: [{ pageSlug: 'free-now', pageType: 'productHome' }],
            promotions: {
              promotionalOffers: [
                { promotionalOffers: [{ startDate: '2026-06-05T00:00:00Z', endDate: '2026-06-12T00:00:00Z', discountSetting: { discountPercentage: 0 } }] },
              ],
            },
          },
          {
            title: 'Upcoming',
            id: 'offer2',
            namespace: 'ns2',
            promotions: {
              promotionalOffers: [],
            },
          },
          {
            title: 'Half Off',
            id: 'offer3',
            namespace: 'ns3',
            promotions: {
              promotionalOffers: [
                { promotionalOffers: [{ startDate: '2026-06-05T00:00:00Z', endDate: '2026-06-12T00:00:00Z', discountSetting: { discountPercentage: 50 } }] },
              ],
            },
          },
          {
            title: 'Expired',
            id: 'offer4',
            namespace: 'ns4',
            productSlug: 'expired/home',
            promotions: {
              promotionalOffers: [
                { promotionalOffers: [{ startDate: '2026-05-01T00:00:00Z', endDate: '2026-05-08T00:00:00Z', discountSetting: { discountPercentage: 0 } }] },
              ],
            },
          },
        ],
      },
    },
  },
};

describe('epic api', () => {
  it('keeps only games that are 100% off right now', () => {
    const games = parseFreeGames(fixture, NOW);
    expect(games).toEqual([
      {
        id: 'offer1',
        storeId: 'epic',
        title: 'Free Now',
        url: 'https://store.epicgames.com/en-US/p/free-now',
        endsAt: '2026-06-12T00:00:00Z',
        meta: { namespace: 'ns1', offerId: 'offer1' },
      },
    ]);
  });

  it('handles empty responses', () => {
    expect(parseFreeGames({}, NOW)).toEqual([]);
  });

  it('fetches from the public endpoint and surfaces HTTP errors', async () => {
    const ok = jest.fn().mockResolvedValue({ ok: true, json: async () => fixture });
    expect(await fetchFreeGames(ok as unknown as typeof fetch, NOW)).toHaveLength(1);
    expect(ok.mock.calls[0][0]).toBe(buildPromotionsUrl());
    const bad = jest.fn().mockResolvedValue({ ok: false, status: 503 });
    await expect(fetchFreeGames(bad as unknown as typeof fetch, NOW)).rejects.toThrow('503');
  });
});

describe('epic claim helpers', () => {
  const game: FreeGame = { id: 'offer1', storeId: 'epic', title: 'Free Now', url: 'x', meta: { namespace: 'ns1', offerId: 'offer1' } };

  it('builds the purchase URL and rejects games without ids', () => {
    expect(buildPurchaseUrl(game)).toContain('offers=1-ns1-offer1-');
    expect(() => buildPurchaseUrl({ ...game, meta: undefined })).toThrow();
  });

  it('injects syntactically valid JavaScript', () => {
    expect(() => new Function(EPIC_CLAIM_SCRIPT)).not.toThrow();
  });

  it('parses outcome messages defensively', () => {
    expect(parseOutcome('{"status":"claimed","message":"ok"}')).toEqual({ status: 'claimed', message: 'ok' });
    expect(parseOutcome('nope').status).toBe('failed');
    expect(parseOutcome('{"status":"weird"}').status).toBe('failed');
  });
});

describe('epic adapter claim', () => {
  const game: FreeGame = { id: 'offer1', storeId: 'epic', title: 'Free Now', url: 'x', meta: { namespace: 'ns1', offerId: 'offer1' } };
  const accounts = { isConnected: async () => true };

  it('needs the app when no runner is available', async () => {
    const r = await createEpicAdapter(accounts).claim(game);
    expect(r.status).toBe('requires_app');
  });

  it('maps runner outcomes and uses the purchase URL', async () => {
    const run = jest.fn().mockResolvedValue({ status: 'claimed', message: 'Order confirmed.' });
    const r = await createEpicAdapter(accounts, { claimRunner: { run } as WebClaimRunner }).claim(game);
    expect(r.status).toBe('claimed');
    expect(run.mock.calls[0][0].url).toContain('offers=1-ns1-offer1-');
  });

  it('disconnects the store when the session expired', async () => {
    const onSessionExpired = jest.fn().mockResolvedValue(undefined);
    const run = jest.fn().mockResolvedValue({ status: 'login_required' });
    const r = await createEpicAdapter(accounts, { claimRunner: { run }, onSessionExpired }).claim(game);
    expect(r.status).toBe('failed');
    expect(onSessionExpired).toHaveBeenCalledWith('epic');
  });

  it('reports runner exceptions as failures', async () => {
    const run = jest.fn().mockRejectedValue(new Error('webview died'));
    const r = await createEpicAdapter(accounts, { claimRunner: { run } }).claim(game);
    expect(r).toMatchObject({ status: 'failed', message: 'webview died' });
  });
});
