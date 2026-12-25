import { describe, it, expect } from 'vitest';
import { buildPrintDocument, contentWidthPx, decodeHtmlFile, safeFileTitle, type PrintOptions } from './html-pdf.lib';

const O: PrintOptions = { css: '', size: 'A4', landscape: false, margin: 15, backgrounds: true, remote: false, title: 'My page' };
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

describe('buildPrintDocument', () => {
  it('puts a strict policy first and drops scripts, handlers stay dead', () => {
    const { html } = buildPrintDocument('<script>x()</script><p onclick="y()">Hi</p><script src="https://a.example/x.js"></script>', O);
    const doc = parse(html);
    const first = doc.head.firstElementChild!;
    expect(first.getAttribute('http-equiv')).toBe('Content-Security-Policy');
    expect(first.getAttribute('content')).toContain("default-src 'none'");
    expect(first.getAttribute('content')).not.toContain('http');
    expect(doc.querySelector('script')).toBeNull();
    expect(doc.body.textContent).toContain('Hi');
  });
  it('removes tags that could load or navigate by themselves', () => {
    const { html } = buildPrintDocument('<head><meta http-equiv="refresh" content="0;url=https://a.example"><meta http-equiv="content-security-policy" content="img-src *"><link rel="preconnect" href="https://a.example"><link rel="dns-prefetch" href="https://b.example"></head><p>x', O);
    expect(html).not.toMatch(/a\.example|b\.example|refresh/);
    expect(html.match(/Content-Security-Policy/gi)).toHaveLength(1);
  });
  it('counts what is blocked and what is missing', () => {
    const src = '<link rel="stylesheet" href="https://a.example/s.css"><style>@import "https://a.example/i.css"; p{background:url(https://a.example/bg.png)}</style><img src="//a.example/1.png"><img src="files/2.png"><img src="data:image/gif;base64,R0"><img srcset="https://a.example/3.png 2x"><div style="background:url(\'x.png\')"></div>';
    expect(buildPrintDocument(src, O)).toMatchObject({ remote: 5, missing: 2 });
  });
  it('resolves relative names against the page’s own web base', () => {
    const r = buildPrintDocument('<base href="https://a.example/dir/"><img src="1.png"><a href="b.html">b</a>', { ...O, remote: true });
    expect(r).toMatchObject({ remote: 1, missing: 0 });
    expect(parse(r.html).querySelector('base')!.getAttribute('href')).toBe('https://a.example/dir/');
    const none = parse(buildPrintDocument('<img src="1.png">', { ...O, remote: true }).html);
    expect(none.querySelector('base')!.getAttribute('href')).toBe('https://missing.invalid/'); // never this site
  });
  it('allows pictures, styles and fonts from the web only when asked', () => {
    const csp = parse(buildPrintDocument('<p>x', { ...O, remote: true }).html).head.firstElementChild!.getAttribute('content')!;
    expect(csp).toMatch(/img-src[^;]*https:/);
    expect(csp).toMatch(/style-src[^;]*https:/);
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toContain('script-src');
  });
  it('survives an old page made of frames', () => {
    expect(buildPrintDocument('<frameset><frame src="https://a.example"></frameset>', O).html).not.toContain('a.example');
  });
  it('sets the page size and margins last, over the page’s own', () => {
    const { html } = buildPrintDocument('<body><p>x</p><style>@page{size:A3}</style></body>', { ...O, size: 'F4', landscape: true, margin: 10 });
    expect(html).toContain('@page { size: 330mm 215mm !important; margin: 10mm !important; }');
    expect(html.lastIndexOf('@page')).toBeGreaterThan(html.indexOf('size:A3'));
    const own = buildPrintDocument('<style>@page{size:A3}</style>', { ...O, size: 'html' }).html;
    expect(own.match(/@page/g)).toHaveLength(1);
  });
  it('adds the CSS without letting it close its tag', () => {
    const doc = parse(buildPrintDocument('<p>x</p>', { ...O, css: 'p{color:red}</style><img src=x>' }).html);
    expect(doc.querySelector('img')).toBeNull();
    expect(doc.documentElement.outerHTML).toContain('p{color:red}');
  });
  it('keeps the doctype, language and body attributes, and sets the title', () => {
    const { html } = buildPrintDocument('<!doctype html><html lang="id"><title>a</title><body class="c">x', O);
    expect(html).toMatch(/^<!DOCTYPE html>/);
    const doc = parse(html);
    expect([doc.documentElement.lang, doc.body.className, doc.title]).toEqual(['id', 'c', 'My page']);
    expect(buildPrintDocument('<title> Halo </title>x', O).pageTitle).toBe('Halo');
  });
  it('keeps links inside the page working and does not send others to this site', () => {
    const doc = parse(buildPrintDocument('<a href="#s">1</a><a href="other.html">2</a><a href="https://a.example/">3</a>', O).html);
    expect([...doc.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['about:srcdoc#s', 'about:srcdoc#', 'https://a.example/']);
  });
});

it('works out the text width of the page', () => {
  expect(contentWidthPx(O)).toBe(Math.round((180 / 25.4) * 96));
  expect(contentWidthPx({ ...O, landscape: true, margin: 0 })).toBe(Math.round((297 / 25.4) * 96));
});

it('makes a usable file name', () => {
  expect(safeFileTitle('a/b: "c"? ')).toBe('a b c');
  expect(safeFileTitle('  ')).toBe('');
});

it('reads files in their own character set', () => {
  expect(decodeHtmlFile(new TextEncoder().encode('<p>é'))).toBe('<p>é');
  expect(decodeHtmlFile(Uint8Array.from([...new TextEncoder().encode('<meta charset="windows-1252"><p>'), 0xe9]))).toContain('<p>é');
  expect(decodeHtmlFile(Uint8Array.from([0xff, 0xfe, 0x41, 0]))).toBe('A');
});
