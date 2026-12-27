import { describe, it, expect } from 'vitest';
import { joinPages, layoutText, linesOf, pageText, paragraphsOf, uprightRuns, type Run } from './pdf-text.lib';

/** One run; a letter is half as wide as it is high. */
const r = (text: string, x: number, y: number, height = 10, more: Partial<Run> = {}): Run => ({ text, x, y, height, width: text.length * height * 0.5, angle: 0, ...more });

describe('linesOf', () => {
  it('joins runs on a line and puts a space only where there is a gap', () => {
    expect(linesOf([r('Good', 0, 20), r('Web', 20, 20), r('Tools', 40, 20.4), r('Next', 0, 32)]).map(l => l.text)).toEqual(['GoodWeb Tools', 'Next']);
  });
  it('keeps the order of the file, so columns are not mixed', () => {
    expect(linesOf([r('left one', 0, 20), r('left two', 0, 32), r('right one', 200, 20), r('right two', 200, 32)]).map(l => l.text)).toEqual(['left one', 'left two', 'right one', 'right two']);
  });
  it('a raised number stays on its line', () => {
    expect(linesOf([r('water', 0, 20), r('2', 25, 17, 6), r('is wet', 32, 20)]).map(l => l.text)).toEqual(['water2 is wet']);
  });
  it('right-to-left runs get their spaces too', () => {
    expect(linesOf([r('שלום', 100, 20), r('עולם', 75, 20)]).map(l => l.text)).toEqual(['שלום עולם']);
  });
});

describe('paragraphsOf', () => {
  const p = (...runs: Run[]) => paragraphsOf(linesOf(runs));
  it('joins the lines of a paragraph and splits at a bigger gap', () => {
    expect(p(r('This is the first line of', 0, 20), r('one paragraph.', 0, 32), r('A second one after space', 0, 60), r('goes on.', 0, 72))).toEqual(['This is the first line of one paragraph.', 'A second one after space goes on.']);
  });
  it('splits at an indented first line, a list item and a heading', () => {
    expect(p(r('Heading', 0, 20, 18), r('body text body text body', 0, 40), r('ends.', 0, 52), r('Indented begins here now', 15, 64), r('and goes on', 0, 76), r('• first', 0, 88), r('• second', 0, 100), r('2. third', 0, 112)))
      .toEqual(['Heading', 'body text body text body ends.', 'Indented begins here now and goes on', '• first', '• second', '2. third']);
  });
  it('splits after a short line that ends a sentence', () => {
    expect(p(r('a long line that fills the whole width', 0, 20), r('and stops.', 0, 32), r('a new long line that fills the width', 0, 44))).toHaveLength(2);
  });
  it('mends words split at the end of a line, but keeps real hyphens', () => {
    expect(p(r('this is an exam-', 0, 20), r('ple of a word', 0, 32))).toEqual(['this is an example of a word']);
    expect(p(r('semua anak-', 0, 20), r('anak bermain', 0, 32))).toEqual(['semua anak-anak bermain']);
    expect(p(r('from Jakarta-', 0, 20), r('Bandung by train', 0, 32))).toEqual(['from Jakarta-Bandung by train']);
    expect(p(r('a well-known man and well-', 0, 20), r('known woman', 0, 32))).toEqual(['a well-known man and well-known woman']);
  });
});

describe('layoutText', () => {
  it('keeps columns under each other', () => {
    const t = layoutText([r('Item', 0, 20), r('Price', 200, 20), r('Tea', 0, 34), r('10', 200, 34), r('Coffee with milk', 0, 48), r('25', 200, 48)]).split('\n');
    expect(t).toHaveLength(3);
    expect(t[1].indexOf('10')).toBe(t[0].indexOf('Price')); expect(t[2].indexOf('25')).toBe(t[0].indexOf('Price')); expect(t[0].indexOf('Price')).toBe(40);
  });
  it('sorts by place, keeps the left margin away and shows bigger gaps as empty lines', () => {
    expect(layoutText([r('below', 50, 62), r('top', 50, 20), r('mid', 50, 32)])).toBe('top\nmid\n\nbelow');
  });
  it('never glues or loses text when it is wider than its place', () => {
    const t = layoutText([r('wwwwwwwwww', 0, 20, 10, { width: 20 }), r('next', 21, 20), r('iiii', 0, 32, 10, { width: 40 })]);
    expect(t).toContain('wwwwwwwwww'); expect(t).toContain('next');
  });
});

describe('turned pages', () => {
  it('text that runs up the page is read as if upright', () => {
    // Reading bottom to top (angle -90): the next line is to the right.
    const up = (text: string, x: number, y: number): Run => ({ ...r(text, x, y), angle: -90 });
    expect(pageText([up('first line', 20, 200), up('second line', 32, 200)], 'lines')).toBe('first line\nsecond line');
    expect(pageText([up('A', 20, 200), up('B', 20, 100)], 'layout')).toMatch(/^A +B$/);
  });
  it('side notes come after the main text', () => {
    expect(pageText([{ ...r('margin note', 5, 300), angle: -90 }, r('main text of the page', 20, 20), r('more main text', 20, 32)], 'lines')).toBe('main text of the page\nmore main text\n\nmargin note');
    expect(uprightRuns([])).toEqual([]);
  });
});

it('joinPages marks pages or only leaves an empty line; empty pages are skipped', () => {
  const pages = [{ n: 1, text: 'a' }, { n: 2, text: '' }, { n: 3, text: 'c' }];
  expect(joinPages(pages, n => `--- Page ${n} ---`)).toBe('--- Page 1 ---\na\n\n--- Page 3 ---\nc'); expect(joinPages(pages, null)).toBe('a\n\nc');
});
