// Text of a PDF page as plain text. A PDF only knows pieces of text at places on the
// page, so lines, paragraphs and columns have to be worked out from those places.

/** A piece of text on the page as shown: points, origin top-left, y is the baseline. */
export interface Run { text: string; x: number; y: number; width: number; height: number; /** degrees, clockwise */ angle: number }
export interface Line { text: string; x: number; right: number; y: number; height: number }
export type TextMode = 'paragraphs' | 'lines' | 'layout';

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[(s.length - 1) >> 1] : 0; };
const quarter = (angle: number) => ((Math.round(angle / 90) * 90) % 360 + 360) % 360;

/** Turn runs so the direction most letters have is upright; the others follow as groups of their own. */
export function uprightRuns(runs: Run[]): Run[][] {
  const groups = new Map<number, Run[]>();
  for (const r of runs) { const q = quarter(r.angle); (groups.get(q) ?? groups.set(q, []).get(q)!).push(r); }
  const letters = (g: Run[]) => g.reduce((s, r) => s + r.text.length, 0);
  return [...groups].sort(([, a], [, b]) => letters(b) - letters(a)).map(([q, g]) => g.map(r =>
    ({ ...r, angle: 0, x: q === 90 ? r.y : q === 180 ? -r.x : q === 270 ? -r.y : r.x, y: q === 90 ? -r.x : q === 180 ? -r.y : q === 270 ? r.x : r.y })));
}

/** Empty space between two runs on a line, whichever way the script runs. */
const gapOf = (a: { x: number; right: number }, b: Run) => Math.max(b.x - a.right, a.x - (b.x + b.width));

/** Lines in the order of the file, which is nearly always the order of reading. */
export function linesOf(runs: Run[]): Line[] {
  const out: Line[] = [];
  let line: Line | null = null, last = { x: 0, right: 0 };
  for (const r of runs) {
    if (!r.text) continue;
    const tall = line ? Math.max(line.height, r.height) : 0;
    if (line && Math.abs(r.y - line.y) < tall * 0.5) {
      const gap = gapOf(last, r);
      if (gap > r.height * 0.2 && !/\s$/.test(line.text) && !/^\s/.test(r.text)) line.text += ' ';
      line.text += r.text;
      if (r.height > line.height) { line.height = r.height; line.y = r.y; }
      line.x = Math.min(line.x, r.x); line.right = Math.max(line.right, r.x + r.width);
    } else {
      line = { text: r.text, x: r.x, right: r.x + r.width, y: r.y, height: r.height };
      out.push(line);
    }
    last = { x: r.x, right: r.x + r.width };
  }
  return out.map(l => ({ ...l, text: l.text.replace(/\s+$/, '') })).filter(l => l.text.trim());
}

const LIST = /^\s*(?:[•▪◦●○■□➢✓*·–—-]\s|\(?(?:\d{1,3}|[a-zA-Z])[.)]\s)/;

/** Join the lines of each paragraph. */
export function paragraphsOf(lines: Line[]): string[] {
  const steps = lines.slice(1).map((l, i) => l.y - lines[i].y).filter((d, i) => d > 0 && d < lines[i].height * 3);
  const usual = Math.min(median(steps) || Infinity, median(lines.map(l => l.height)) * 2.2);
  const all = lines.map(l => l.text).join('\n').toLowerCase();
  const out: string[] = [];
  lines.forEach((l, i) => {
    const p = lines[i - 1];
    if (!p) { out.push(l.text.trim()); return; }
    const step = l.y - p.y, h = p.height;
    const right = Math.max(...lines.filter(k => Math.abs(k.x - p.x) < h * 3).map(k => k.right)), wide = right - p.x;
    const starts = step <= 0 || step > usual * 1.35 || Math.max(l.height, h) / Math.min(l.height, h) > 1.2 || LIST.test(l.text) || l.x > p.x + h * 0.9
      || (/[.!?:]["”’)]?$/.test(p.text) && p.right < right - wide * 0.15);
    if (starts) { out.push(l.text.trim()); return; }
    const before = out[out.length - 1], next = l.text.trim();
    const a = /([\p{L}\p{M}]+)[-\u00ad\u2010]$/u.exec(before)?.[1], b = /^[\p{L}\p{M}]+/u.exec(next)?.[0];
    if (a && b) {
      // A word cut in two loses its hyphen; "anak-anak", "Jakarta-Bandung" and words written with one elsewhere keep it.
      const keep = !before.endsWith('\u00ad') && (a.toLowerCase() === b.toLowerCase() || /^\p{Lu}/u.test(b) || all.includes(`${a}-${b}`.toLowerCase()));
      out[out.length - 1] = (keep ? before : before.slice(0, -1)) + next;
    } else if (/[\u3040-\u30ff\u3400-\u9fff]$/.test(before) && /^[\u3040-\u30ff\u3400-\u9fff]/.test(next)) out[out.length - 1] += next; // no spaces in Chinese and Japanese
    else out[out.length - 1] += ` ${next}`;
  });
  return out;
}

/** Text at its place on the page, made with spaces and empty lines. */
export function layoutText(runs: Run[]): string {
  const list = runs.filter(r => r.text.trim());
  if (!list.length) return '';
  const rows: Run[][] = [];
  for (const r of [...list].sort((a, b) => a.y - b.y)) {
    const row = rows[rows.length - 1];
    if (row && r.y - row[0].y < Math.min(row[0].height, r.height) * 0.6) row.push(r); else rows.push([r]);
  }
  // Letters as narrow as the narrower runs, so that text rarely runs past the place of the next column.
  const widths = list.filter(r => r.text.length > 2 && r.width > 0).map(r => r.width / r.text.length).sort((a, b) => a - b);
  const left = Math.min(...list.map(r => r.x)), right = Math.max(...list.map(r => r.x + r.width));
  const cell = Math.max(widths[Math.floor(widths.length * 0.15)] ?? list[0].height * 0.5, (right - left) / 240, 0.1);
  const height = median(rows.slice(1).map((r, i) => r[0].y - rows[i][0].y)) || list[0].height * 1.2;
  let out = '';
  rows.forEach((row, i) => {
    if (i) out += '\n'.repeat(Math.min(6, Math.max(1, Math.round((row[0].y - rows[i - 1][0].y) / height - 0.25))));
    let line = '', end = -Infinity;
    for (const r of row.sort((a, b) => a.x - b.x)) {
      const gap = r.x - end, at = Math.round((r.x - left) / cell);
      if (gap > r.height * 0.2) line = line.padEnd(Math.max(at, line && !/\s$/.test(line) ? line.length + 1 : 0));
      line += r.text;
      end = r.x + r.width;
    }
    out += line.trimEnd();
  });
  return out;
}

export function pageText(runs: Run[], mode: TextMode): string {
  return uprightRuns(runs).map(g => {
    if (mode === 'layout') return layoutText(g);
    const lines = linesOf(g);
    return mode === 'lines' ? lines.map(l => l.text).join('\n') : paragraphsOf(lines).join('\n\n');
  }).filter(Boolean).join('\n\n');
}

export function joinPages(pages: { n: number; text: string }[], mark: ((n: number) => string) | null): string {
  return pages.filter(p => p.text).map(p => (mark ? `${mark(p.n)}\n${p.text}` : p.text)).join('\n\n');
}
