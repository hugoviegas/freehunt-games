import type { FreeGame, WebClaimOutcome } from '../types';

/**
 * Epic's one-click checkout page for a single offer.
 * NOTE: URL format and the DOM heuristics below are best-effort, written without access to the
 * live site; they must be verified on a device and will need upkeep when Epic changes its UI.
 */
export function buildPurchaseUrl(game: FreeGame): string {
  const { namespace, offerId } = game.meta ?? {};
  if (!namespace || !offerId) throw new Error('Epic game is missing namespace/offerId');
  return (
    'https://store.epicgames.com/purchase?highlightColor=0078f2' +
    `&offers=1-${encodeURIComponent(namespace)}-${encodeURIComponent(offerId)}-` +
    '&showNavigation=true'
  );
}

/**
 * Script injected into the purchase page. It only clicks buttons the user would click
 * ("Place order", "I agree") and reports the outcome; it never reads or sends credentials.
 */
export const EPIC_CLAIM_SCRIPT = `
(function () {
  if (window.__freehuntRunning) return;
  window.__freehuntRunning = true;
  var done = false;
  function post(status, message) {
    if (done) return;
    done = true;
    window.ReactNativeWebView.postMessage(JSON.stringify({ status: status, message: message }));
  }
  function text(el) { return (el.innerText || el.textContent || '').trim(); }
  function clickButton(re) {
    var els = document.querySelectorAll('button, [role="button"]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (re.test(text(el)) && !el.disabled && el.getAttribute('aria-disabled') !== 'true') {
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
      if (/\\/id\\/(login|register)/.test(location.pathname)) {
        clearInterval(timer);
        return post('login_required', 'Epic asked to sign in again.');
      }
      var body = text(document.body || document.documentElement).toLowerCase();
      if (/already (own|in your library)|in library/.test(body) && !/place order/.test(body)) {
        clearInterval(timer);
        return post('already_owned', 'Game is already in the library.');
      }
      if (/thank you for (buying|your purchase)|order (is )?(complete|confirmed)|your order has been placed/.test(body)) {
        clearInterval(timer);
        return post('claimed', 'Order confirmed.');
      }
      if (clickButton(/^(i agree|accept|agree)\\b/i)) return;
      if (clickButton(/^place order$/i)) return;
    } catch (e) {
      clearInterval(timer);
      post('failed', String(e));
    }
    if (ticks > 180) {
      clearInterval(timer);
      post('failed', 'Timed out waiting for the checkout page.');
    }
  }, 1000);
})();
true;
`;

export function parseOutcome(raw: string): WebClaimOutcome {
  try {
    const v = JSON.parse(raw) as Partial<WebClaimOutcome>;
    if (v.status === 'claimed' || v.status === 'already_owned' || v.status === 'login_required' || v.status === 'failed') {
      return { status: v.status, message: typeof v.message === 'string' ? v.message : undefined };
    }
  } catch {
    // fall through
  }
  return { status: 'failed', message: 'Unrecognized message from claim page.' };
}
