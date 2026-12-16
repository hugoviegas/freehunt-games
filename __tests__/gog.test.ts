import { JSDOM } from 'jsdom';

import { createGogAdapter } from '../src/stores/adapters/gog';
import { buildCatalogUrl, fetchFreeGames, parseFreeGames } from '../src/stores/gog/api';
import { buildGameUrl, GOG_CLAIM_SCRIPT } from '../src/stores/gog/claimScript';
import type { FreeGame, WebClaimRunner } from '../src/stores/types';

const fixture = {
  products: [
    { id: '1', title: 'Giveaway', slug: 'giveaway_game', storeLink: 'https://www.gog.com/en/game/giveaway_game', price: { finalMoney: { amount: '0.00' }, baseMoney: { amount: '19.99' } } },
    { id: '2', title: 'Discounted', slug: 'discounted', price: { finalMoney: { amount: '4.99' }, baseMoney: { amount: '19.99' } } },
    { id: '3', title: 'Always Free', slug: 'always_free', price: { finalMoney: { amount: '0.00' }, baseMoney: { amount: '0.00' } } },
    { id: '4', title: 'Bad Slug', slug: '../evil', price: { finalMoney: { amount: '0.00' }, baseMoney: { amount: '9.99' } } },
    { id: '1', title: 'Giveaway dup', slug: 'giveaway_game', price: { finalMoney: { amount: '0.00' }, baseMoney: { amount: '19.99' } } },
    { title: 'No id' },
  ],
};

describe('gog api', () => {
  it('keeps only real giveaways with safe slugs, deduplicated', () => {
    expect(parseFreeGames(fixture)).toEqual([
      {
        id: '1',
        storeId: 'gog',
        title: 'Giveaway',
        url: 'https://www.gog.com/en/game/giveaway_game',
        meta: { slug: 'giveaway_game' },
      },
    ]);
  });

  it('handles empty/odd responses and HTTP errors', async () => {
    expect(parseFreeGames({})).toEqual([]);
    const ok = jest.fn().mockResolvedValue({ ok: true, json: async () => fixture });
    expect(await fetchFreeGames(ok as unknown as typeof fetch)).toHaveLength(1);
    expect(ok.mock.calls[0][0]).toBe(buildCatalogUrl());
    expect(buildCatalogUrl()).toContain('discounted=eq%3Atrue');
    const bad = jest.fn().mockResolvedValue({ ok: false, status: 500 });
    await expect(fetchFreeGames(bad as unknown as typeof fetch)).rejects.toThrow('500');
  });
});

describe('gog adapter claim', () => {
  const game: FreeGame = { id: '1', storeId: 'gog', title: 'Giveaway', url: 'x', meta: { slug: 'giveaway_game' } };
  const accounts = { isConnected: async () => true };

  it('builds the game URL and validates the slug', () => {
    expect(buildGameUrl(game)).toBe('https://www.gog.com/en/game/giveaway_game');
    expect(() => buildGameUrl({ ...game, meta: { slug: '../x' } })).toThrow();
  });

  it('needs the app without a runner, maps outcomes, and disconnects on expiry', async () => {
    expect((await createGogAdapter(accounts).claim(game)).status).toBe('requires_app');
    const ok = jest.fn().mockResolvedValue({ status: 'claimed' });
    expect((await createGogAdapter(accounts, { claimRunner: { run: ok } as WebClaimRunner }).claim(game)).status).toBe('claimed');
    const onSessionExpired = jest.fn().mockResolvedValue(undefined);
    const expired = jest.fn().mockResolvedValue({ status: 'login_required' });
    const r = await createGogAdapter(accounts, { claimRunner: { run: expired }, onSessionExpired }).claim(game);
    expect(r.status).toBe('failed');
    expect(onSessionExpired).toHaveBeenCalledWith('gog');
  });
});

describe('gog claim script (DOM behaviour)', () => {
  let dom: JSDOM;
  function run(html: string, path = '/en/game/giveaway_game', host = 'www.gog.com') {
    dom = new JSDOM(`<body>${html}</body>`, { url: `https://${host}${path}`, runScripts: 'outside-only' });
    const post = jest.fn();
    (dom.window as unknown as { ReactNativeWebView: unknown }).ReactNativeWebView = { postMessage: post };
    dom.window.eval(GOG_CLAIM_SCRIPT);
    return post;
  }
  const status = (post: jest.Mock) => JSON.parse(post.mock.calls[0][0]).status;
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('clicks the claim button on the game page', () => {
    run('<button id="b">Add to library</button>');
    const click = jest.fn();
    dom.window.document.getElementById('b')!.addEventListener('click', click);
    jest.advanceTimersByTime(1000);
    expect(click).toHaveBeenCalled();
  });

  it('falls back to Add to cart, then completes checkout', () => {
    run('<button id="c">Add to cart</button>');
    const cart = jest.fn();
    dom.window.document.getElementById('c')!.addEventListener('click', cart);
    jest.advanceTimersByTime(1000);
    expect(cart).toHaveBeenCalled();
    run('<button id="o">Complete order</button>', '/en/checkout');
    const order = jest.fn();
    dom.window.document.getElementById('o')!.addEventListener('click', order);
    jest.advanceTimersByTime(1000);
    expect(order).toHaveBeenCalled();
  });

  it('reports success, already owned and login_required', () => {
    let post = run('<h1>Thank you for your order</h1>', '/en/checkout/thanks');
    jest.advanceTimersByTime(1000);
    expect(status(post)).toBe('claimed');
    post = run('<span>In library</span>');
    jest.advanceTimersByTime(1000);
    expect(status(post)).toBe('already_owned');
    post = run('<p>Sign in</p>', '/login', 'login.gog.com');
    jest.advanceTimersByTime(1000);
    expect(status(post)).toBe('login_required');
  });

  it('times out with failed', () => {
    const post = run('<p>nothing</p><a href="/x">Sign in</a>');
    jest.advanceTimersByTime(185_000);
    expect(status(post)).toBe('failed');
    expect(JSON.parse(post.mock.calls[0][0]).message).toMatch(/\[at www\.gog\.com\/en\/game\/giveaway_game; buttons: Sign in\]/);
  });
});
