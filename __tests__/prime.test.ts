import { JSDOM } from 'jsdom';

import { createPrimeAdapter } from '../src/stores/adapters/prime';
import { buildOfferUrl, parseDiscovered } from '../src/stores/prime/api';
import { PRIME_CLAIM_SCRIPT, PRIME_DISCOVER_SCRIPT } from '../src/stores/prime/scripts';
import type { FreeGame, WebClaimRunner } from '../src/stores/types';
import { parseOutcome } from '../src/stores/webClaim';

const url = 'https://gaming.amazon.com/cool-game/dp/amzn1.pg.item.abc-123';

describe('prime api', () => {
  it('keeps only well-formed offers on gaming.amazon.com', () => {
    const games = parseDiscovered([
      { id: 'amzn1.pg.item.abc-123', title: ' Cool Game ', url },
      { id: 'amzn1.pg.item.abc-123', title: 'dup', url },
      { id: 'x', title: 'Evil', url: 'https://evil.example.com/a' },
      { id: 'x y', title: 'Bad id', url },
      { id: 'ok2', title: '', url },
      { id: 'ok3', title: 'No url' },
      null,
    ]);
    expect(games).toEqual([{ id: 'amzn1.pg.item.abc-123', storeId: 'prime', title: 'Cool Game', url }]);
    expect(parseDiscovered('nope')).toEqual([]);
  });

  it('rejects non-Prime offer URLs', () => {
    const g: FreeGame = { id: 'a', storeId: 'prime', title: 'T', url };
    expect(buildOfferUrl(g)).toBe(url);
    expect(() => buildOfferUrl({ ...g, url: 'https://evil.example.com/' })).toThrow();
  });

  it('round-trips discovery data through parseOutcome', () => {
    const o = parseOutcome(JSON.stringify({ status: 'discovered', data: [{ id: 'a' }] }));
    expect(o).toMatchObject({ status: 'discovered', data: [{ id: 'a' }] });
  });
});

describe('prime adapter', () => {
  const accounts = { isConnected: async () => true };
  const game: FreeGame = { id: 'amzn1.pg.item.abc-123', storeId: 'prime', title: 'Cool Game', url };

  it('returns no games without a runner (background) and requires the app to claim', async () => {
    const a = createPrimeAdapter(accounts);
    expect(await a.checkFreeGames()).toEqual([]);
    expect((await a.claim(game)).status).toBe('requires_app');
  });

  it('discovers through a hidden runner request and validates the data', async () => {
    const run = jest.fn().mockResolvedValue({ status: 'discovered', data: [{ id: 'amzn1.pg.item.abc-123', title: 'Cool Game', url }, { id: 'bad', title: 'x', url: 'http://x' }] });
    const games = await createPrimeAdapter(accounts, { claimRunner: { run } as WebClaimRunner }).checkFreeGames();
    expect(games).toHaveLength(1);
    expect(run.mock.calls[0][0]).toMatchObject({ hidden: true, url: 'https://gaming.amazon.com/home' });
  });

  it('handles expired sessions and discovery failures', async () => {
    const onSessionExpired = jest.fn().mockResolvedValue(undefined);
    const expired = jest.fn().mockResolvedValue({ status: 'login_required' });
    expect(await createPrimeAdapter(accounts, { claimRunner: { run: expired }, onSessionExpired }).checkFreeGames()).toEqual([]);
    expect(onSessionExpired).toHaveBeenCalledWith('prime');
    const failed = jest.fn().mockResolvedValue({ status: 'failed', message: 'Timed out' });
    await expect(createPrimeAdapter(accounts, { claimRunner: { run: failed } }).checkFreeGames()).rejects.toThrow('Timed out');
  });

  it('maps claim outcomes', async () => {
    const run = jest.fn().mockResolvedValue({ status: 'claimed' });
    expect((await createPrimeAdapter(accounts, { claimRunner: { run } }).claim(game)).status).toBe('claimed');
    const odd = jest.fn().mockResolvedValue({ status: 'discovered' });
    expect((await createPrimeAdapter(accounts, { claimRunner: { run: odd } }).claim(game)).status).toBe('failed');
  });
});

describe('prime scripts (DOM behaviour)', () => {
  let dom: JSDOM;
  function run(script: string, html: string, path = '/home') {
    dom = new JSDOM(`<body>${html}</body>`, { url: `https://gaming.amazon.com${path}`, runScripts: 'outside-only' });
    const post = jest.fn();
    const w = dom.window as unknown as { ReactNativeWebView: unknown; scrollTo: () => void };
    w.ReactNativeWebView = { postMessage: post };
    w.scrollTo = () => undefined;
    dom.window.eval(script);
    return post;
  }
  const msg = (post: jest.Mock) => JSON.parse(post.mock.calls[0][0]);
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('discovers claimable free games and skips already claimed ones', () => {
    const post = run(
      PRIME_DISCOVER_SCRIPT,
      `<div data-a-target="offer-list-FGWP_FULL">
         <div class="item-card"><h3>Game A</h3><a href="/game-a/dp/amzn1.pg.item.aaa?ref=x">Claim</a></div>
         <div class="item-card"><h3>Game B</h3><a href="/game-b/dp/amzn1.pg.item.bbb">Claimed</a></div>
       </div>`,
    );
    jest.advanceTimersByTime(1000);
    const m = msg(post);
    expect(m.status).toBe('discovered');
    expect(m.data).toEqual([{ id: 'amzn1.pg.item.aaa', title: 'Game A', url: 'https://gaming.amazon.com/game-a/dp/amzn1.pg.item.aaa' }]);
  });

  it('reports login_required and times out when nothing loads', () => {
    let post = run(PRIME_DISCOVER_SCRIPT, '<p>sign in</p>', '/ap/signin');
    jest.advanceTimersByTime(1000);
    expect(msg(post).status).toBe('login_required');
    post = run(PRIME_DISCOVER_SCRIPT, '<p>empty</p>');
    jest.advanceTimersByTime(45_000);
    expect(msg(post).status).toBe('failed');
  });

  it('claims: clicks once, then confirms Claimed', () => {
    const post = run(PRIME_CLAIM_SCRIPT, '<button id="b">Get game</button>', '/cool/dp/amzn1.pg.item.aaa');
    const click = jest.fn();
    dom.window.document.getElementById('b')!.addEventListener('click', click);
    jest.advanceTimersByTime(1000);
    expect(click).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1000);
    expect(click).toHaveBeenCalledTimes(1);
    dom.window.document.body.innerHTML = '<button>Claimed</button>';
    jest.advanceTimersByTime(1000);
    expect(msg(post).status).toBe('claimed');
  });

  it('reports already claimed when no click happened', () => {
    const post = run(PRIME_CLAIM_SCRIPT, '<button>In library</button>', '/cool/dp/amzn1.pg.item.aaa');
    jest.advanceTimersByTime(1000);
    expect(msg(post).status).toBe('already_owned');
  });
});
