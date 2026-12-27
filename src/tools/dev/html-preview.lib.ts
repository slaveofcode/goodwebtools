/** Build one page from HTML, CSS and JavaScript, for a sandboxed preview or a download. Pure. */

export interface Parts { html: string; css: string; js: string }
export interface Spot { part: 'html' | 'css' | 'js'; line: number }
export interface PreviewMessage { token: string; level: 'log' | 'info' | 'warn' | 'error' | 'debug' | 'clear'; text: string; line?: number }

/**
 * Runs inside the preview before anything else and sends console output and
 * errors to the page around it. Plain text, so that no build step can touch it.
 */
export const BRIDGE = String.raw`function (w, c, token) {
var left = 1000;
function send(level, text, line) {
  if (left < 0) return;
  if (left-- === 0) { level = 'warn'; text = '…'; }
  w.parent.postMessage({ token: token, level: level, text: String(text).slice(0, 5000), line: line }, '*');
}
function show(v, top, seen) {
  if (typeof v === 'string') return top ? v : JSON.stringify(v);
  if (typeof v === 'bigint') return v + 'n';
  if (v === null || typeof v !== 'object') return String(v);
  if (seen.indexOf(v) >= 0) return '[circular]';
  if (seen.length > 5) return '…';
  var next = seen.concat([v]);
  function each(list, f) { var a = Array.prototype.slice.call(list, 0, 100).map(f); if (list.length > 100) a.push('…'); return a.join(', '); }
  try {
    if (v instanceof Error) return v.name + ': ' + v.message;
    if (Array.isArray(v)) return '[' + each(v, function (x) { return show(x, false, next); }) + ']';
    if (v instanceof Date || v instanceof RegExp) return String(v);
    if (v instanceof Map) return 'Map(' + v.size + ') {' + each(Array.from(v), function (e) { return show(e[0], false, next) + ' => ' + show(e[1], false, next); }) + '}';
    if (v instanceof Set) return 'Set(' + v.size + ') {' + each(Array.from(v), function (x) { return show(x, false, next); }) + '}';
    if (v.nodeType === 1) return v.outerHTML;
    var name = v.constructor && v.constructor !== Object && v.constructor.name;
    return (name ? name + ' ' : '') + '{' + each(Object.keys(v), function (k) { return k + ': ' + show(v[k], false, next); }) + '}';
  } catch (e) { return Object.prototype.toString.call(v); }
}
function text(args) { return Array.prototype.map.call(args, function (a) { return show(a, true, []); }).join(' '); }
['log', 'info', 'warn', 'error', 'debug'].forEach(function (level) {
  var own = c[level];
  c[level] = function () { send(level, text(arguments)); own.apply(c, arguments); };
});
c.table = c.dir = c.log;
c.assert = function (ok) { if (!ok) send('error', 'Assertion failed: ' + text(Array.prototype.slice.call(arguments, 1))); };
c.clear = function () { send('clear', ''); };
w.alert = function (m) { send('info', 'alert: ' + m); };
w.confirm = function (m) { send('info', 'confirm: ' + m); return true; };
w.prompt = function (m, d) { send('info', 'prompt: ' + m); return d === undefined ? '' : String(d); };
w.addEventListener('error', function (e) { if (e.message) send('error', e.message, e.lineno); });
w.addEventListener('unhandledrejection', function (e) { send('error', 'Unhandled promise rejection: ' + show(e.reason, true, [])); });
}`;

const safeCss = (css: string) => css.replace(/<\/style/gi, '<\\/style');
const safeJs = (js: string) => js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

const isDocument = (html: string) => /<!doctype|<html[\s>]|<head[\s>]|<body[\s>]/i.test(html);

type Segment = [text: string, spot?: Spot];

/** Styles and scripts placed inside the HTML. `first` goes before everything that can run. */
function segments({ html, css, js }: Parts, first: string): Segment[] {
  const style: Segment[] = css.trim() ? [['<style>\n'], [safeCss(css), { part: 'css', line: 1 }], ['\n</style>\n']] : [];
  const script: Segment[] = js.trim() ? [['<script>\n'], [safeJs(js), { part: 'js', line: 1 }], ['\n</script>\n']] : [];
  const lineAt = (i: number) => html.slice(0, i).split('\n').length;
  const piece = (from: number, to: number): Segment => [html.slice(from, to), { part: 'html', line: lineAt(from) }];

  const start = /<head(\s[^>]*)?>/i.exec(html) ?? /<html(\s[^>]*)?>/i.exec(html) ?? /<!doctype[^>]*>/i.exec(html);
  const a = start ? start.index + start[0].length : 0;
  const head = html.slice(a).search(/<\/head\s*>/i);
  const b = head >= 0 ? a + head : a;
  const end = html.toLowerCase().lastIndexOf('</body');
  const c = end >= b ? end : html.length;
  return [piece(0, a), [first], piece(a, b), ...style, piece(b, c), ...(script.length ? [['\n'] as Segment] : []), ...script, piece(c, html.length)];
}

export interface Preview { doc: string; locate: (line: number) => Spot | null }

/** The page for the sandboxed frame, and a way back from its line numbers to the editors. */
export function buildPreview(parts: Parts, token: string): Preview {
  const bridge = `<script>(${BRIDGE.replace(/\n/g, ' ')})(window, console, ${JSON.stringify(token)})</script>`;
  const segs = segments(parts, bridge);
  if (!isDocument(parts.html)) segs.unshift(['<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">']);
  const locate = (line: number) => {
    let at = 1;
    let found: Spot | null = null;
    for (const [text, spot] of segs) {
      const lines = text.split('\n').length - 1;
      // Several pieces can share a line; the last one with a place in an editor wins.
      if (spot && text && line >= at && line <= at + lines) found = { part: spot.part, line: spot.line + line - at };
      at += lines;
    }
    return found;
  };
  return { doc: segs.map(s => s[0]).join(''), locate };
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One self-contained .html file. */
export function combine(parts: Parts, title: string): string {
  if (isDocument(parts.html)) return segments(parts, '').map(s => s[0]).join('');
  const style = parts.css.trim() ? `<style>\n${safeCss(parts.css)}\n</style>\n` : '';
  const script = parts.js.trim() ? `<script>\n${safeJs(parts.js)}\n</script>\n` : '';
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${style}</head>
<body>
${parts.html}
${script}</body>
</html>
`;
}

/** Move inline <style> and plain <script> blocks of a page into their own editors. */
export function splitDocument(text: string): Parts {
  const css: string[] = [], js: string[] = [];
  const html = text
    .replace(/<style>([\s\S]*?)<\/style\s*>\n?/gi, (_, body: string) => { css.push(body.trim()); return ''; })
    .replace(/<script(?:\s+type=["']?text\/javascript["']?)?\s*>([\s\S]*?)<\/script\s*>\n?/gi, (_, body: string) => { js.push(body.trim()); return ''; });
  return { html, css: css.join('\n\n'), js: js.join('\n\n') };
}
