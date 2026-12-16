import { JSDOM } from 'jsdom';

import { createSteamAdapter } from '../src/stores/adapters/steam';
import { buildFeaturedUrl, fetchFreeGames, parseFreeGames } from '../src/stores/steam/api';
import { buildAppUrl, STEAM_CLAIM_SCRIPT } from '../src/stores/steam/claimScript';
import type { FreeGame, WebClaimRunner } from '../src/stores/types';

const NOW = new Date('2026-06-10T12:00:00Z');
const future = Math.floor(new Date('2026-06-12T00:00:00Z').getTime() / 1000);
const past = Math.floor(new Date('2026-06-01T00:00:00Z').getTime() / 1000);

const fixture = {
  specials: {
    id: 'cat_specials',
    items: [
      { id: 111, name: 'Free Keep', discount_percent: 100, original_price: 1999, final_price: 0, discount_expiration: future },
      { id: 222, name: 'Half Off', discount_percent: 50, original_price: 1999, final_price: 999 },
      { id: 333, name: 'Expired Free', discount_percent: 100, original_price: 999, final_price: 0, discount_expiration: past },
      { id: 444, name: 'Free To Play', discount_percent: 0, original_price: 0, final_price: 0 },
    ],
  },
  top_sellers: { items: [{ id: 111, name: 'Free Keep', discount_percent: 100, original_price: 1999, final_price: 0 }] },
  status: 1,
};

describe('steam api', () => {
  it('keeps only real 100%-off promotions, deduplicated', () => {
    expect(parseFreeGames(fixture, NOW)).toEqual([
      {
        id: '111',
        storeId: 'steam',
        title: 'Free Keep',
        url: 'https://store.steampowered.com/app/111/',
        endsAt: '2026-06-12T00:00:00.000Z',
        meta: { appId: '111' },
      },
    ]);
  });

  it('tolerates unexpected shapes and surfaces HTTP errors', async () => {
    expect(parseFreeGames({ a: null, b: { items: 'x' } }, NOW)).toEqual([]);
    const ok = jest.fn().mockResolvedValue({ ok: true, json: async () => fixture });
    expect(await fetchFreeGames(ok as unknown as typeof fetch, NOW)).toHaveLength(1);
    expect(ok.mock.calls[0][0]).toBe(buildFeaturedUrl());
    const bad = jest.fn().mockResolvedValue({ ok: false, status: 429 });
    await expect(fetchFreeGames(bad as unknown as typeof fetch, NOW)).rejects.toThrow('429');
  });
});

describe('steam adapter claim', () => {
  const game: FreeGame = { id: '111', storeId: 'steam', title: 'Free Keep', url: 'x', meta: { appId: '111' } };
  const accounts = { isConnected: async () => true };

  it('builds the app URL and validates the id', () => {
    expect(buildAppUrl(game)).toBe('https://store.steampowered.com/app/111/');
    expect(() => buildAppUrl({ ...game, meta: { appId: '1/../x' } })).toThrow();
  });

  it('needs the app without a runner, and maps runner outcomes', async () => {
    expect((await createSteamAdapter(accounts).claim(game)).status).toBe('requires_app');
    const run = jest.fn().mockResolvedValue({ status: 'claimed' });
    const r = await createSteamAdapter(accounts, { claimRunner: { run } as WebClaimRunner }).claim(game);
    expect(r.status).toBe('claimed');
    expect(run.mock.calls[0][0].url).toBe('https://store.steampowered.com/app/111/');
  });

  it('disconnects on expired session', async () => {
    const onSessionExpired = jest.fn().mockResolvedValue(undefined);
    const run = jest.fn().mockResolvedValue({ status: 'login_required' });
    const r = await createSteamAdapter(accounts, { claimRunner: { run }, onSessionExpired }).claim(game);
    expect(r.status).toBe('failed');
    expect(onSessionExpired).toHaveBeenCalledWith('steam');
  });
});

describe('steam claim script (DOM behaviour)', () => {
  let dom: JSDOM;
  function run(html: string, path = '/app/111/', pre?: (w: JSDOM['window']) => void) {
    dom = new JSDOM(`<body>${html}</body>`, { url: `https://store.steampowered.com${path}`, runScripts: 'outside-only' });
    const post = jest.fn();
    (dom.window as unknown as { ReactNativeWebView: unknown }).ReactNativeWebView = { postMessage: post };
    pre?.(dom.window);
    dom.window.eval(STEAM_CLAIM_SCRIPT);
    return post;
  }
  const status = (post: jest.Mock) => JSON.parse(post.mock.calls[0][0]).status;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('clicks Add to Account on the game block but skips demos', () => {
    run(
      `<div class="game_area_purchase_game" id="demo"><h2>Download Game Demo</h2><a id="d">Add to Account</a></div>
       <div class="game_area_purchase_game" id="full"><h2>Buy Game</h2><a id="f">Add to Account</a></div>`,
    );
    const demo = jest.fn();
    const full = jest.fn();
    dom.window.document.getElementById('d')!.addEventListener('click', demo);
    dom.window.document.getElementById('f')!.addEventListener('click', full);
    jest.advanceTimersByTime(1000);
    expect(full).toHaveBeenCalled();
    expect(demo).not.toHaveBeenCalled();
  });

  it('clicks Purchase for myself on the cart page', () => {
    run('<a id="p">Purchase for myself</a>', '/cart/');
    const click = jest.fn();
    dom.window.document.getElementById('p')!.addEventListener('click', click);
    jest.advanceTimersByTime(1000);
    expect(click).toHaveBeenCalled();
  });

  it('accepts the agreement before completing checkout', () => {
    run('<input type="checkbox" id="accept_ssa"><button id="c">Complete</button>', '/checkout/?x=1');
    const done = jest.fn();
    dom.window.document.getElementById('c')!.addEventListener('click', done);
    jest.advanceTimersByTime(1000);
    expect((dom.window.document.getElementById('accept_ssa') as HTMLInputElement).checked).toBe(true);
    expect(done).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1000);
    expect(done).toHaveBeenCalled();
  });

  it('reports success, already owned and login_required', () => {
    let post = run('<h1>Thank you for your purchase!</h1>', '/checkout/receipt');
    jest.advanceTimersByTime(1000);
    expect(status(post)).toBe('claimed');
    post = run('<div class="game_area_already_owned">In library</div>');
    jest.advanceTimersByTime(1000);
    expect(status(post)).toBe('already_owned');
    post = run('<p>Sign in</p>', '/login/?redir=x');
    jest.advanceTimersByTime(1000);
    expect(status(post)).toBe('login_required');
    post = run('<p>store</p>', '/app/111/', (w) => ((w as unknown as { g_steamID: boolean }).g_steamID = false));
    jest.advanceTimersByTime(1000);
    expect(status(post)).toBe('login_required');
  });

  it('times out with failed', () => {
    const post = run('<p>nothing</p>');
    jest.advanceTimersByTime(185_000);
    expect(status(post)).toBe('failed');
  });
});
