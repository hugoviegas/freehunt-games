/**
 * JS snippet shared by the injected claim scripts. On timeouts it describes where the page is
 * stuck (path + visible button/link labels, truncated) so selectors can be fixed from the
 * diagnostics log. Query strings and page text are NOT included.
 */
export const DESCRIBE_PAGE_JS = `
function describePage() {
  try {
    var labels = [];
    var els = document.querySelectorAll('button, a, [role="button"], input[type="submit"]');
    for (var i = 0; i < els.length && labels.length < 15; i++) {
      var t = (els[i].value || els[i].innerText || els[i].textContent || '').replace(/\\s+/g, ' ').trim();
      if (t && t.length <= 40) labels.push(t);
    }
    return ' [at ' + location.hostname + location.pathname + '; buttons: ' + labels.join(' | ') + ']';
  } catch (e) {
    return '';
  }
}
`;
