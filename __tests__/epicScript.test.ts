import { JSDOM } from 'jsdom';

import { EPIC_CLAIM_SCRIPT } from '../src/stores/epic/claimScript';

let dom: JSDOM;

function run(html: string, path = '/purchase') {
  dom = new JSDOM(`<body>${html}</body>`, {
    url: `https://store.epicgames.com${path}`,
    runScripts: 'outside-only',
  });
  const post = jest.fn();
  (dom.window as unknown as { ReactNativeWebView: unknown }).ReactNativeWebView = { postMessage: post };
  dom.window.eval(EPIC_CLAIM_SCRIPT);
  return post;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('epic claim script (DOM behaviour)', () => {
  it('clicks "Place Order", then reports success once the page confirms', () => {
    const post = run('<button id="b">Place Order</button>');
    const click = jest.fn();
    dom.window.document.getElementById('b')!.addEventListener('click', click);
    jest.advanceTimersByTime(1000);
    expect(click).toHaveBeenCalled();
    dom.window.document.body.innerHTML = '<h1>Thank you for buying</h1>';
    jest.advanceTimersByTime(1000);
    expect(JSON.parse(post.mock.calls[0][0]).status).toBe('claimed');
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('reports already owned', () => {
    const post = run('<p>Already in your library</p>');
    jest.advanceTimersByTime(1000);
    expect(JSON.parse(post.mock.calls[0][0]).status).toBe('already_owned');
  });

  it('reports login_required on the sign-in page', () => {
    const post = run('<p>Sign in</p>', '/id/login');
    jest.advanceTimersByTime(1000);
    expect(JSON.parse(post.mock.calls[0][0]).status).toBe('login_required');
  });

  it('times out with failed', () => {
    const post = run('<p>nothing useful</p>');
    jest.advanceTimersByTime(185_000);
    expect(JSON.parse(post.mock.calls[0][0]).status).toBe('failed');
  });
});
