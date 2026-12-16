import { DESCRIBE_PAGE_JS } from '../scriptDebug';
/**
 * Scripts for Prime Gaming (gaming.amazon.com). There is no public API for the offers, so
 * discovery reads the page the signed-in user sees. NOTE: selectors/heuristics are best-effort,
 * written without live access, and are unverified. Neither script reads credentials.
 */

/** Opens /home and posts the list of claimable "Free games" cards as `discovered` data. */
export const PRIME_DISCOVER_SCRIPT = `
(function () {
  if (window.__freehuntRunning) return;
  window.__freehuntRunning = true;
  var done = false;
${DESCRIBE_PAGE_JS}
  function post(status, message, data) {
    if (done) return;
    done = true;
    window.ReactNativeWebView.postMessage(JSON.stringify({ status: status, message: message, data: data }));
  }
  function text(el) { return (el.innerText || el.textContent || '').trim(); }
  var ticks = 0;
  var timer = setInterval(function () {
    ticks++;
    try {
      if (/^\\/ap\\/(signin|mfa|cvf)/.test(location.pathname) || /ap\\/signin/.test(location.href)) {
        clearInterval(timer);
        return post('login_required', 'Amazon asked to sign in again.');
      }
      var section = document.querySelector('[data-a-target="offer-list-FGWP_FULL"]');
      if (section) {
        window.scrollTo(0, document.body.scrollHeight);
        var links = section.querySelectorAll('a[href*="/dp/"]');
        if (links.length > 0 || ticks > 12) {
          var out = [];
          var seen = {};
          for (var i = 0; i < links.length; i++) {
            var a = links[i];
            var card = a.closest('.item-card, [data-a-target="item-card"]') || a;
            var label = text(card);
            if (/(claimed|in library)/i.test(label) && !/(claim|get game)/i.test(label.replace(/claimed/ig, ''))) continue;
            var m = /amzn1\\.pg\\.item\\.[A-Za-z0-9-]+/.exec(a.href);
            if (!m || seen[m[0]]) continue;
            seen[m[0]] = true;
            var h = card.querySelector('h3, [data-a-target="item-card-title"], .item-card-details__body__primary');
            var title = (h && text(h)) || a.getAttribute('aria-label') || text(a).split('\\n')[0];
            out.push({ id: m[0], title: title, url: a.href.split('?')[0] });
          }
          clearInterval(timer);
          return post('discovered', '', out);
        }
      }
    } catch (e) {
      clearInterval(timer);
      post('failed', String(e));
    }
    if (ticks > 40) {
      clearInterval(timer);
      post('failed', 'Timed out loading Prime Gaming. Make sure you are signed in.' + describePage());
    }
  }, 1000);
})();
true;
`;

/** On an offer page: clicks "Get game"/"Claim" once and confirms the button turned into "Claimed". */
export const PRIME_CLAIM_SCRIPT = `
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
  function buttons() { return document.querySelectorAll('button, a, [role="button"]'); }
  function find(re) {
    var els = buttons();
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (re.test(text(el)) && !el.disabled && el.getAttribute('aria-disabled') !== 'true') return el;
    }
    return null;
  }
  var KEY = '__freehunt_clicked';
  var ticks = 0;
  var timer = setInterval(function () {
    ticks++;
    try {
      if (/ap\\/(signin|mfa|cvf)/.test(location.href)) {
        clearInterval(timer);
        return post('login_required', 'Amazon asked to sign in again.');
      }
      var clicked = sessionStorage.getItem(KEY) === '1';
      var owned = find(/^(claimed|in library|view in library)$/i);
      if (owned) {
        clearInterval(timer);
        return clicked ? post('claimed', 'Claimed on Prime Gaming.') : post('already_owned', 'Already claimed.');
      }
      var btn = find(/^(get game|claim( now)?|get)$/i);
      if (btn && !clicked) {
        sessionStorage.setItem(KEY, '1');
        btn.click();
        return;
      }
      if (clicked && find(/^(complete claim|confirm|continue)$/i)) {
        find(/^(complete claim|confirm|continue)$/i).click();
        return;
      }
    } catch (e) {
      clearInterval(timer);
      post('failed', String(e));
    }
    if (ticks > 90) {
      clearInterval(timer);
      post('failed', 'Timed out waiting for Prime Gaming.' + describePage());
    }
  }, 1000);
})();
true;
`;
