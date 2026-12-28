import { describe, it, expect, vi } from 'vitest';
import { buildPreview, combine, BRIDGE, splitDocument } from './html-preview.lib';

describe('buildPreview', () => {
  const parts = { html: '<p>Hi</p>\n<b>x</b>', css: 'p { color: red }\nb { top: 0 }', js: 'const a = 1;\nboom();' };
  it('puts the bridge first, then styles, page and script', () => {
    const { doc } = buildPreview(parts, 'tok');
    expect(doc).toMatch(/^<!DOCTYPE html>/);
    expect(doc.indexOf('<script>')).toBeLessThan(doc.indexOf('<style>'));
    expect(doc.indexOf('<style>')).toBeLessThan(doc.indexOf('<p>Hi</p>'));
    expect(doc.indexOf('<p>Hi</p>')).toBeLessThan(doc.indexOf('const a = 1;'));
    expect(doc).toContain('"tok"');
  });
  it('turns a line of the whole page back into a line of the editor', () => {
    const { doc, locate } = buildPreview(parts, 'tok');
    const line = (s: string) => doc.slice(0, doc.indexOf(s)).split('\n').length;
    expect(locate(line('boom();'))).toEqual({ part: 'js', line: 2 });
    expect(locate(line('const a'))).toEqual({ part: 'js', line: 1 });
    expect(locate(line('<b>x</b>'))).toEqual({ part: 'html', line: 2 });
    expect(locate(9999)).toBeNull();
    expect(locate(0)).toBeNull();
  });
  it('keeps a full page as it is and fills in the missing parts', () => {
    const html = '<!doctype html>\n<html lang="id">\n<head>\n<title>T</title>\n</head>\n<body>\n<i>a</i>\n</body>\n</html>';
    const { doc, locate } = buildPreview({ html, css: 'i{}', js: 'go()' }, 't');
    expect(doc.match(/<!doctype/gi)).toHaveLength(1);
    expect(doc.match(/<head>/g)).toHaveLength(1);
    expect(doc.indexOf('i{}')).toBeLessThan(doc.indexOf('</head>'));
    expect(doc.indexOf('go()')).toBeLessThan(doc.indexOf('</body>'));
    const at = (s: string) => locate(doc.slice(0, doc.indexOf(s)).split('\n').length);
    expect(at('<title>')).toEqual({ part: 'html', line: 4 });
    expect(at('<i>a</i>')).toEqual({ part: 'html', line: 7 });
  });
  it('is not fooled by <header> or by </body> inside a script', () => {
    const { doc } = buildPreview({ html: '<header>a</header>', css: 'x{}', js: '' }, 't');
    expect(doc.indexOf('x{}')).toBeLessThan(doc.indexOf('<header>'));
    const page = '<html><body><script>var s="</body>";</script><p>end</p></body></html>';
    const out = buildPreview({ html: page, css: '', js: 'go()' }, 't').doc;
    expect(out).toContain('var s="</body>";');
    expect(out.indexOf('go()')).toBeGreaterThan(out.indexOf('<p>end</p>'));
  });
  it('code cannot close its own tag', () => {
    const { doc } = buildPreview({ html: '', css: 'a{content:"</style>"}', js: 'x = "</script><!--";' }, 't');
    expect(doc).toContain('"<\\/script><\\!--"');
    expect(doc).toContain('"<\\/style>"');
  });
});

describe('combine and splitDocument', () => {
  it('writes one clean file, and leaves out empty parts', () => {
    expect(combine({ html: '<p>a</p>', css: 'p{}', js: 'go()' }, 'My page')).toBe(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>My page</title>
<style>
p{}
</style>
</head>
<body>
<p>a</p>
<script>
go()
</script>
</body>
</html>
`);
    const bare = combine({ html: '<p>a</p>', css: ' ', js: '' }, 'a & <b>');
    expect(bare).not.toMatch(/<style|<script/);
    expect(bare).toContain('<title>a &amp; &lt;b&gt;</title>');
  });
  it('takes inline styles and scripts out of a page, but only plain ones', () => {
    const p = splitDocument('<html><head><style>\np{}\n</style></head><body><p>a</p><script src="x.js"></script><script type="application/json">{}</script><script>\ngo()\n</script></body></html>');
    expect(p.css).toBe('p{}');
    expect(p.js).toBe('go()');
    expect(p.html).toContain('<script src="x.js">');
    expect(p.html).toContain('application/json');
    expect(p.html).not.toContain('go()');
  });
});

describe('BRIDGE', () => {
  const run = (code: string) => {
    const sent: { type: string; level?: string; text?: string; line?: number }[] = [];
    const listeners: Record<string, (e: unknown) => void> = {};
    const win = { addEventListener: (n: string, f: (e: unknown) => void) => { listeners[n] = f; }, parent: { postMessage: (m: never) => sent.push(m) } } as Record<string, unknown>;
    const fake = { log: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), clear: vi.fn() };
    new Function('window', 'console', `(${BRIDGE})(window, console, "tok");${code}`)(win, fake);
    return { sent, listeners };
  };
  it('sends readable values', () => {
    const { sent } = run(`const o={a:1,s:"x"};o.me=o;console.log("n",1,null,undefined,[1,"a"],o,()=>1,new Error("bad"),new Map([["k",2]]),10n);console.warn("w");`);
    expect(sent[0]).toMatchObject({ level: 'log', token: 'tok' });
    expect(sent[0].text).toMatch(/^n 1 null undefined \[1, "a"\] \{a: 1, s: "x", me: \[circular\]\} \(\)=>1 Error: bad.* Map\(1\) \{"k" => 2\} 10n$/s);
    expect(sent[1]).toMatchObject({ level: 'warn', text: 'w' });
  });
  it('reports errors with their line, alerts, and stops a flood', () => {
    const { sent, listeners } = run(`window.alert("hey");for(let i=0;i<5000;i++)console.log(i);`);
    expect(sent[0]).toMatchObject({ level: 'info', text: 'alert: hey' });
    expect(sent.length).toBeLessThanOrEqual(1002);
    const quiet = run('');
    quiet.listeners.error({ message: 'Uncaught ReferenceError: x', lineno: 12 });
    quiet.listeners.unhandledrejection({ reason: new Error('late') });
    expect(quiet.sent[0]).toMatchObject({ level: 'error', text: 'Uncaught ReferenceError: x', line: 12 });
    expect(quiet.sent[1].text).toContain('late');
    expect(listeners.error).toBeTypeOf('function');
  });
});
