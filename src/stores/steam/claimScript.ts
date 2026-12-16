import { DESCRIBE_PAGE_JS } from '../scriptDebug';
import type { FreeGame } from '../types';

/**
 * Steam store page of the app. The script then walks Add to Account -> cart -> checkout.
 * NOTE: selectors/heuristics are best-effort and unverified against the live site.
 */
export function buildAppUrl(game: FreeGame): string {
  const appId = game.meta?.appId;
  if (!appId || !/^\d+$/.test(appId)) throw new Error('Steam game is missing a numeric appId');
  return `https://store.steampowered.com/app/${appId}/`;
}

/**
 * Injected on every page of the flow (it is re-injected after each navigation). It only clicks
 * what the user would click and never reads or sends credentials.
 */
export const STEAM_CLAIM_SCRIPT = `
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
  function clickIn(root, re) {
    var els = (root || document).querySelectorAll('a, button, input[type="submit"], [role="button"]');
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
      var path = location.pathname;
      var body = text(document.body || document.documentElement).toLowerCase();
      if (/^\\/login/.test(path) || window.g_steamID === false) {
        clearInterval(timer);
        return post('login_required', 'Steam asked to sign in again.');
      }
      if (/^\\/agecheck/.test(path)) {
        var year = document.getElementById('ageYear');
        if (year) {
          year.value = '1990';
          year.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (clickIn(document, /view (page|product page)|continue/i)) return;
        return;
      }
      if (/thank you for your purchase|has been added to your account|purchase is complete|your purchase has been completed/.test(body)) {
        clearInterval(timer);
        return post('claimed', 'Added to account.');
      }
      if (document.querySelector('.game_area_already_owned')) {
        clearInterval(timer);
        return post('already_owned', 'Game is already in the library.');
      }
      if (/^\\/cart/.test(path)) {
        if (clickIn(document, /purchase for myself/i)) return;
      }
      if (/^\\/checkout/.test(path)) {
        var ssa = document.getElementById('accept_ssa');
        if (ssa && !ssa.checked) { ssa.click(); return; }
        if (clickIn(document, /^(complete|confirm|place order|purchase|finish)\\b/i)) return;
      }
      if (/^\\/app\\//.test(path)) {
        var blocks = document.querySelectorAll('.game_area_purchase_game');
        for (var i = 0; i < blocks.length; i++) {
          var heading = blocks[i].querySelector('h1, h2');
          if (heading && /demo|playtest/i.test(text(heading))) continue;
          if (clickIn(blocks[i], /^add to account$/i)) return;
        }
      }
    } catch (e) {
      clearInterval(timer);
      post('failed', String(e));
    }
    if (ticks > 180) {
      clearInterval(timer);
      post('failed', 'Timed out waiting for Steam checkout.' + describePage());
    }
  }, 1000);
})();
true;
`;
