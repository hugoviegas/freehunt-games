import { DESCRIBE_PAGE_JS } from '../scriptDebug';
import type { FreeGame } from '../types';

/**
 * GOG store page of the game. The script then claims it ("Add to library") or goes through
 * cart and checkout. NOTE: heuristics are best-effort and unverified against the live site.
 */
export function buildGameUrl(game: FreeGame): string {
  const slug = game.meta?.slug;
  if (!slug || !/^[a-z0-9_]+$/i.test(slug)) throw new Error('GOG game is missing a valid slug');
  return `https://www.gog.com/en/game/${slug}`;
}

/** Injected on every page of the flow; only clicks what the user would click. */
export const GOG_CLAIM_SCRIPT = `
(function () {
  if (window.__freehuntRunning) return;
  window.__freehuntRunning = true;
  var done = false;
${DESCRIBE_PAGE_JS}
  function post(status, message) {
    if (done) return;
    done = true;
    window.ReactNativeWebView.postMessage(JSON.stringify({ status: status, message: message }));
  }
  function text(el) { return (el.innerText || el.textContent || '').trim(); }
  function click(re) {
    var els = document.querySelectorAll('a, button, input[type="submit"], [role="button"]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var label = el.value || text(el);
      if (re.test(label) && !el.disabled && el.getAttribute('aria-disabled') !== 'true') {
        el.click();
        return true;
      }
    }
    return false;
  }
  var ticks = 0;
  var timer = setInterval(function () {
    ticks++;
    try {
      var host = location.hostname;
      var path = location.pathname;
      var body = text(document.body || document.documentElement).toLowerCase();
      if (/^(login|auth)\\./.test(host) || /^\\/(login|signin)/.test(path)) {
        clearInterval(timer);
        return post('login_required', 'GOG asked to sign in again.');
      }
      if (/thank you for (your )?(order|purchase)|order (is )?(complete|confirmed)|now in your library|added to your library/.test(body)) {
        clearInterval(timer);
        return post('claimed', 'Added to library.');
      }
      if (/^\\/(\\w\\w(-\\w\\w)?\\/)?checkout/.test(path) || /^\\/(\\w\\w(-\\w\\w)?\\/)?cart/.test(path)) {
        if (click(/^(complete order|place order|pay now|continue|checkout)$/i)) return;
      }
      if (/\\/game\\//.test(path)) {
        if (/\\bin library\\b|already (own|in your library)/.test(body)) {
          clearInterval(timer);
          return post('already_owned', 'Game is already in the library.');
        }
        if (click(/^(add to library|claim( now)?|get it now|get for free)$/i)) return;
        if (click(/^add to cart$/i)) return;
        if (click(/^(go to checkout|checkout)$/i)) return;
      }
    } catch (e) {
      clearInterval(timer);
      post('failed', String(e));
    }
    if (ticks > 180) {
      clearInterval(timer);
      post('failed', 'Timed out waiting for GOG. Make sure you are signed in.' + describePage());
    }
  }, 1000);
})();
true;
`;
