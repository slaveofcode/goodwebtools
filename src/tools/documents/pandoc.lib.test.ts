import { describe, it, expect } from 'vitest';
import { pandocArgs, PANDOC_TARGETS, PANDOC_INPUT_ACCEPT, isPandocInput, convertCopy } from './pandoc.lib';

describe('pandocArgs', () => {
  it('converts markdown to docx', () => {
    expect(pandocArgs('a.md', 'docx', {})).toEqual({ args: ['a.md', '-o', 'a.docx'], outName: 'a.docx' });
  });
  it('html standalone embeds resources', () => {
    const { args, outName } = pandocArgs('a.docx', 'html', { standalone: true });
    expect(outName).toBe('a.html');
    expect(args).toContain('-s');
    expect(args).toContain('--embed-resources');
  });
  it('txt output is plain text', () => {
    const { args, outName } = pandocArgs('a.md', 'txt', {});
    expect(outName).toBe('a.txt');
    expect(args.join(' ')).toContain('-t plain');
  });
  it('reads a .txt input as markdown', () => {
    expect(pandocArgs('a.txt', 'docx', {}).args).toEqual(['a.txt', '-f', 'markdown', '-o', 'a.docx']);
  });
  it('latex output uses .tex', () => {
    expect(pandocArgs('a.md', 'latex', {}).outName).toBe('a.tex');
  });
  it('toc adds --toc, and -s where the format needs a full document', () => {
    expect(pandocArgs('a.md', 'docx', { toc: true }).args).toContain('--toc');
    const h = pandocArgs('a.md', 'html', { toc: true }).args;
    expect(h).toContain('--toc');
    expect(h).toContain('-s');
  });
  it('standalone alone does not add embed-resources for non-html', () => {
    const a = pandocArgs('a.md', 'latex', { standalone: true }).args;
    expect(a).toContain('-s');
    expect(a).not.toContain('--embed-resources');
  });
  it('never writes over the input file', () => {
    expect(pandocArgs('a.md', 'md', {}).outName).toBe('a-converted.md');
    expect(pandocArgs('a.txt', 'txt', {}).outName).toBe('a-converted.txt');
    expect(pandocArgs('a.html', 'html', {}).outName).not.toBe('a.html');
  });
  it('handles names without an extension and with several dots', () => {
    expect(pandocArgs('notes.v2.md', 'epub', {}).outName).toBe('notes.v2.epub');
    expect(pandocArgs('README', 'docx', {}).outName).toBe('README.docx');
  });
});

describe('inputs and copy', () => {
  it('accepts the documented extensions only', () => {
    for (const n of ['a.md', 'a.markdown', 'a.docx', 'a.odt', 'a.epub', 'a.html', 'a.htm', 'a.rst', 'a.tex', 'a.TXT']) expect(isPandocInput(n)).toBe(true);
    for (const n of ['a.pdf', 'a.png', 'a']) expect(isPandocInput(n)).toBe(false);
    expect(PANDOC_INPUT_ACCEPT).toContain('.markdown');
  });
  it('lists every target', () => {
    expect(PANDOC_TARGETS.map(t => t.value)).toEqual(['docx', 'odt', 'epub', 'html', 'md', 'rst', 'latex', 'txt']);
  });
  it('never uses "alat" in Indonesian', () => {
    expect(JSON.stringify(convertCopy.id)).not.toMatch(/\balat\b/i);
  });
});
