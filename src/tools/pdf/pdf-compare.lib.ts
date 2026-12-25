// Compare PDFs: word-level text diff per page (pdf.js text) and a pixel diff
// of the rendered pages. Pure helpers only; the island does the rendering.
import type { Lang } from '@/i18n/config';

export type DiffOp = { type: 'same' | 'added' | 'removed'; text: string };
export type PageStatus = 'same' | 'changed' | 'added' | 'removed';
export interface PageDiff { page: number; status: PageStatus; ops: DiffOp[]; added: number; removed: number }

export const words = (text: string): string[] => text.split(/\s+/).filter(Boolean);

/** Past this many edits a page is reported as fully replaced (keeps memory bounded). */
const MAX_EDITS = 4000;

/** Myers' O(ND) diff of two word lists, as merged runs. */
export function diffWords(a: string[], b: string[]): DiffOp[] {
  const n = a.length, m = b.length;
  const raw: { type: DiffOp['type']; text: string }[] = [];
  // Trim the common head and tail first: most pages share most of their words.
  let head = 0;
  while (head < n && head < m && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < n - head && tail < m - head && a[n - 1 - tail] === b[m - 1 - tail]) tail++;
  const A = a.slice(head, n - tail), B = b.slice(head, m - tail);
  for (let i = 0; i < head; i++) raw.push({ type: 'same', text: a[i] });
  raw.push(...myers(A, B));
  for (let i = n - tail; i < n; i++) raw.push({ type: 'same', text: a[i] });
  const out: DiffOp[] = [];
  const pending: { removed: string[]; added: string[] } = { removed: [], added: [] };
  const flush = () => {
    if (pending.removed.length) out.push({ type: 'removed', text: pending.removed.join(' ') });
    if (pending.added.length) out.push({ type: 'added', text: pending.added.join(' ') });
    pending.removed = []; pending.added = [];
  };
  for (const op of raw) {
    if (op.type === 'same') {
      flush();
      const last = out[out.length - 1];
      if (last?.type === 'same') last.text += ` ${op.text}`;
      else out.push({ type: 'same', text: op.text });
    } else pending[op.type].push(op.text);
  }
  flush();
  return out;
}

function myers(a: string[], b: string[]): { type: DiffOp['type']; text: string }[] {
  const n = a.length, m = b.length;
  if (!n) return b.map(text => ({ type: 'added' as const, text }));
  if (!m) return a.map(text => ({ type: 'removed' as const, text }));
  const max = n + m, off = max;
  const v = new Int32Array(2 * max + 2);
  const trace: Int32Array[] = [];
  let found = false;
  for (let d = 0; d <= Math.min(max, MAX_EDITS); d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) { found = true; break; }
    }
    if (found) break;
  }
  if (!found) return [...a.map(text => ({ type: 'removed' as const, text })), ...b.map(text => ({ type: 'added' as const, text }))];
  // Walk the trace back from (n, m).
  const ops: { type: DiffOp['type']; text: string }[] = [];
  let x = n, y = m;
  for (let d = trace.length - 1; d >= 0; d--) {
    const vd = trace[d];
    const k = x - y;
    const prevK = k === -d || (k !== d && vd[off + k - 1] < vd[off + k + 1]) ? k + 1 : k - 1;
    const prevX = d === 0 ? 0 : vd[off + prevK];
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) { ops.push({ type: 'same', text: a[x - 1] }); x--; y--; }
    if (d > 0) {
      if (x === prevX) ops.push({ type: 'added', text: b[y - 1] });
      else ops.push({ type: 'removed', text: a[x - 1] });
    }
    x = prevX; y = prevY;
  }
  return ops.reverse();
}

/** Page-by-page text comparison (page i of A against page i of B). */
export function comparePages(textA: string[], textB: string[]): PageDiff[] {
  const count = Math.max(textA.length, textB.length);
  return Array.from({ length: count }, (_, i) => {
    const page = i + 1;
    if (i >= textB.length) { const w = words(textA[i]); return { page, status: 'removed' as const, ops: w.length ? [{ type: 'removed' as const, text: w.join(' ') }] : [], added: 0, removed: w.length }; }
    if (i >= textA.length) { const w = words(textB[i]); return { page, status: 'added' as const, ops: w.length ? [{ type: 'added' as const, text: w.join(' ') }] : [], added: w.length, removed: 0 }; }
    const ops = diffWords(words(textA[i]), words(textB[i]));
    const count = (t: DiffOp['type']) => ops.filter(o => o.type === t).reduce((s, o) => s + words(o.text).length, 0);
    const added = count('added'), removed = count('removed');
    return { page, status: added || removed ? 'changed' as const : 'same' as const, ops, added, removed };
  });
}

export const changedPages = (pages: PageDiff[]) => pages.filter(p => p.status !== 'same').map(p => p.page);

/**
 * Pixel difference of two same-size RGBA images: a faded copy of A with every
 * pixel that differs (by more than `threshold` on any channel) painted red.
 */
export function pixelDiff(a: Uint8ClampedArray, b: Uint8ClampedArray, width: number, height: number, threshold = 32): { overlay: Uint8ClampedArray; changed: number } {
  const overlay = new Uint8ClampedArray(width * height * 4);
  let changed = 0;
  for (let i = 0; i < width * height * 4; i += 4) {
    const diff = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]), Math.abs(a[i + 3] - b[i + 3]));
    if (diff > threshold) {
      changed++;
      overlay[i] = 230; overlay[i + 1] = 0; overlay[i + 2] = 0;
    } else {
      const grey = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11);
      const faded = 255 - (255 - grey) * 0.3;
      overlay[i] = overlay[i + 1] = overlay[i + 2] = faded;
    }
    overlay[i + 3] = 255;
  }
  return { overlay, changed };
}

const REPORT = {
  en: {
    title: 'PDF comparison', first: 'First', second: 'Second', changedPages: 'Changed pages', none: 'No text differences.',
    page: (n: number, s: PageStatus) => `Page ${n}: ${{ same: 'same', changed: 'changed', added: 'only in the second PDF', removed: 'only in the first PDF' }[s]}`,
    counts: (a: number, r: number) => `${a} word(s) added, ${r} removed`,
  },
  id: {
    title: 'Perbandingan PDF', first: 'Pertama', second: 'Kedua', changedPages: 'Halaman berubah', none: 'Tidak ada perbedaan teks.',
    page: (n: number, s: PageStatus) => `Halaman ${n}: ${{ same: 'sama', changed: 'berubah', added: 'hanya ada di PDF kedua', removed: 'hanya ada di PDF pertama' }[s]}`,
    counts: (a: number, r: number) => `${a} kata ditambah, ${r} dihapus`,
  },
};

/** Plain-text report of a text comparison: `- removed`, `+ added` lines per changed page. */
export function diffReport(pages: PageDiff[], nameA: string, nameB: string, lang: Lang): string {
  const t = REPORT[lang] ?? REPORT.en;
  const changed = changedPages(pages);
  const lines = [t.title, `${t.first}: ${nameA}`, `${t.second}: ${nameB}`, ''];
  if (!changed.length) { lines.push(t.none); return lines.join('\n') + '\n'; }
  lines.push(`${t.changedPages}: ${changed.join(', ')}`, '');
  for (const p of pages) {
    if (p.status === 'same') continue;
    lines.push(t.page(p.page, p.status), t.counts(p.added, p.removed));
    for (const op of p.ops) if (op.type !== 'same') lines.push(`${op.type === 'added' ? '+' : '-'} ${op.text}`);
    lines.push('');
  }
  return lines.join('\n');
}
