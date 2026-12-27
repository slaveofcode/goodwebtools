// Takes a PDF page apart for a slide: which text is where, in which colour and font,
// and which drawing steps to leave out so that the rest can be drawn as a background.

export interface SlideRun {
  text: string;
  /** start of the baseline on the page as shown: points, origin top-left */
  x: number; y: number;
  width: number; size: number;
  /** degrees, clockwise */
  angle: number;
  color: string; alpha: number; font: string; bold: boolean; italic: boolean;
}
export interface PageText {
  runs: SlideRun[];
  /** steps of the operator list that only draw text which is now in `runs` (or never visible) */
  skip: Set<number>;
  /** pieces of invisible text, as put under a scan by OCR */
  hidden: number;
}
type Matrix = [number, number, number, number, number, number];
interface Glyph { unicode?: string; width?: number; isSpace?: boolean; vmetric?: unknown }
interface FontLike { name?: string; fallbackName?: string; bold?: boolean; black?: boolean; italic?: boolean; isType3Font?: boolean; vertical?: boolean; fontMatrix?: number[] }

const mul = (a: Matrix, b: ArrayLike<number>): Matrix => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
/** Letters without a meaning (icon fonts), and scripts written right to left, which a PDF stores in the order drawn. */
const NOT_TEXT = /(?!\s)\p{Cc}|[\ue000-\uf8ff\ufffd]|[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefe]/u;

const KNOWN: [RegExp, string][] = [
  [/^(arial|helvetica|nimbussans|liberationsans)/i, 'Arial'], [/^(times|nimbusrom|liberationserif|cmr|cmbx|cmti|sfrm)/i, 'Times New Roman'], [/^(courier|nimbusmono|liberationmono|cmtt)/i, 'Courier New'],
];
/** The font name as Office writes it, from names like "ABCDEF+OpenSans-BoldItalic". */
export function fontOf(f: FontLike): { font: string; bold: boolean; italic: boolean } {
  const raw = (f.name ?? '').replace(/^[A-Z]{6}\+/, ''), family = raw.replace(/[-,](?:Bold|Italic|Oblique|Regular|Roman|Medium|Semi|Demi|Light|Black|Book|Thin|Extra|Condensed|MT|PS|It\b|BoldMT).*$/i, '').replace(/PS(?:MT)?$|MT$/, '');
  const style = { bold: !!f.bold || !!f.black || /bold|black|heavy|semibold|demi/i.test(raw), italic: !!f.italic || /italic|oblique/i.test(raw) };
  const known = KNOWN.find(([re]) => re.test(family));
  if (known && !/narrow|black|rounded/i.test(family)) return { font: known[1], ...style };
  if (!family || /^g_|^[A-Z]{2,5}\d+$|^F\d+$|^T\d+/i.test(family)) return { font: f.fallbackName === 'serif' ? 'Times New Roman' : f.fallbackName === 'monospace' ? 'Courier New' : 'Arial', ...style };
  return { font: family.replace(/[_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim(), ...style };
}

export function readPageText(
  list: { fnArray: number[]; argsArray: unknown[] }, OPS: Record<string, number>, getFont: (id: string) => unknown, view: ArrayLike<number>, isVisible: (properties: unknown) => boolean,
): PageText {
  const start = { ctm: Array.from(view) as Matrix, fill: '#000000' as string | null, alpha: 1, normal: true, font: null as FontLike | null, size: 0, flip: 1, char: 0, word: 0, hscale: 1, leading: 0, rise: 0, mode: 0 };
  type State = typeof start;
  let s: State = { ...start }, tm: Matrix | null = null, x = 0, y = 0, lineX = 0, lineY = 0, annotation = 0, hidden = 0;
  const stack: State[] = [], marks: boolean[] = [], skip = new Set<number>();
  // Text pieces that follow each other without a new position: leaving out one would move the next, so they stay or go together.
  interface Group { ops: number[]; runs: SlideRun[]; keep: boolean; /** letters drawn as an outline only */ outline: boolean }
  const fresh = (): Group => ({ ops: [], runs: [], keep: false, outline: false }), outlines: Group[] = [];
  let group = fresh();
  const runs: SlideRun[] = [];
  const close = () => { if (group.outline && !group.keep) outlines.push(group); else if (!group.keep) { for (const i of group.ops) skip.add(i); runs.push(...group.runs); } group = fresh(); };
  const name = new Map(Object.entries(OPS).map(([k, v]) => [v, k]));

  const show = (op: number, glyphs: (Glyph | number | null)[]) => {
    const f = s.font;
    group.ops.push(op);
    if (!f || f.isType3Font || f.vertical || annotation || !s.fill || s.fill === 'transparent' || !s.normal || s.mode > 3) group.keep = true;
    if (s.mode === 1) group.outline = true;
    const base = mul(mul(s.ctm, tm ?? [1, 0, 0, 1, 0, 0]), [1, 0, 0, 1, 0, 0]), dir = s.hscale * s.flip, unit = s.size * (f?.fontMatrix?.[0] ?? 0.001);
    const u = [base[0] * dir, base[1] * dir], up = [base[2] * s.flip, base[3] * s.flip], long = Math.hypot(u[0], u[1]), cross = u[0] * up[1] - u[1] * up[0];
    const size = long ? (s.size * Math.abs(cross)) / long : 0;
    if (!(size > 0.5) || cross > 0) group.keep = true; // too small to be text, or mirrored
    const slant = long ? -(u[0] * up[0] + u[1] * up[1]) / Math.abs(cross || 1) : 0;
    const secret = s.mode === 3 || marks.includes(false);
    let at = 0, text = '', from = 0, end = 0;
    const flush = () => {
      if (secret) { if (text.trim()) hidden++; } else if (text.trim() && long) {
        const px = x + from * dir, py = y + s.rise, lead = text.length - text.trimStart().length;
        const look = fontOf(f ?? {});
        group.runs.push({
          text: text.trimEnd().slice(lead), x: base[0] * px + base[2] * py + base[4], y: base[1] * px + base[3] * py + base[5], width: (end - from) * long, size, angle: (Math.atan2(u[1], u[0]) * 180) / Math.PI,
          color: (s.fill ?? '#000000').replace('#', '').toUpperCase(), alpha: s.alpha, font: look.font, bold: look.bold || s.mode === 2, italic: look.italic || Math.abs(slant) > 0.1,
        });
      }
      text = '';
    };
    for (const g of glyphs) {
      if (g === null) continue;
      if (typeof g === 'number') { at -= (g * s.size) / 1000; continue; }
      const ch = g.unicode ?? '', space = !ch.trim(), gap = text ? at - end : 0;
      if (NOT_TEXT.test(ch)) group.keep = true;
      if (gap > s.size * 1.2) flush(); else if (gap > s.size * 0.2 && !/\s$/.test(text) && !space) text += ' ';
      if (!text && !space) from = at;
      if (text || !space) text += ch.replace(/\s/g, ' ');
      const w = (g.width ?? 0) * unit;
      if (!space) end = at + w;
      at += w + ((g.isSpace ? s.word : 0) + s.char) * s.flip;
    }
    flush();
    x += at * dir;
  };

  for (let i = 0; i < list.fnArray.length; i++) {
    const fn = name.get(list.fnArray[i]) ?? '', a = (list.argsArray[i] ?? []) as never[];
    if (/^(beginText|setTextMatrix|moveText|setLeadingMoveText|nextLine)$/.test(fn)) close();
    switch (fn) {
      case 'save': stack.push({ ...s }); break;
      case 'restore': s = stack.pop() ?? s; break;
      case 'transform': s.ctm = mul(s.ctm, a); break;
      case 'paintFormXObjectBegin': stack.push({ ...s }); if (a[0]) s.ctm = mul(s.ctm, a[0]); break;
      case 'paintFormXObjectEnd': s = stack.pop() ?? s; break;
      case 'beginAnnotation': annotation++; stack.push({ ...s }); break;
      case 'endAnnotation': annotation--; s = stack.pop() ?? s; break;
      case 'beginMarkedContent': marks.push(true); break;
      case 'beginMarkedContentProps': marks.push(a[0] !== 'OC' || isVisible(a[1])); break;
      case 'endMarkedContent': marks.pop(); break;
      case 'setFillRGBColor': s.fill = typeof a[0] === 'string' ? a[0] : null; break;
      case 'setFillTransparent': case 'setFillColorN': s.fill = null; break;
      case 'setGState': for (const [k, v] of a[0] as [string, unknown][]) {
        if (k === 'ca') s.alpha = Number(v);
        if (k === 'BM') s.normal = v === 'source-over' || v === 'Normal';
        if (k === 'Font') { const [id, size] = v as [string, number]; s.font = getFont(id) as FontLike; s.size = Math.abs(size); s.flip = size < 0 ? -1 : 1; }
      } break;
      case 'setFont': s.font = getFont(a[0]) as FontLike; s.size = Math.abs(a[1]); s.flip = a[1] < 0 ? -1 : 1; break;
      case 'setCharSpacing': s.char = a[0]; break;
      case 'setWordSpacing': s.word = a[0]; break;
      case 'setHScale': s.hscale = a[0] / 100; break;
      case 'setLeading': s.leading = -a[0]; break;
      case 'setTextRise': s.rise = a[0]; break;
      case 'setTextRenderingMode': s.mode = a[0]; break;
      case 'beginText': tm = null; x = y = lineX = lineY = 0; break;
      case 'setTextMatrix': tm = Array.from(a.length === 1 ? (a[0] as ArrayLike<number>) : a) as Matrix; x = y = lineX = lineY = 0; break;
      case 'setLeadingMoveText': s.leading = a[1]; x = lineX += a[0]; y = lineY += a[1]; break;
      case 'moveText': x = lineX += a[0]; y = lineY += a[1]; break;
      case 'nextLine': x = lineX; y = lineY += s.leading; break;
      case 'showText': show(i, a[0]); break;
      case 'paintImageXObject': case 'paintInlineImageXObject': {
        // A picture on top of text hides it; the text must not come back in front of it.
        close();
        const [p, q, r, t, e, f] = s.ctm, xs = [e, e + p, e + r, e + p + r], ys = [f, f + q, f + t, f + q + t], box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        if (s.alpha > 0.9) for (let k = runs.length - 1; k >= 0; k--) {
          const o = runs[k], rad = (o.angle * Math.PI) / 180, cx = o.x + (Math.cos(rad) * o.width) / 2, cy = o.y + (Math.sin(rad) * o.width) / 2;
          if (cx > box[0] && cx < box[2] && cy > box[1] && cy < box[3]) runs.splice(k, 1);
        }
      }
    }
  }
  close();
  // An outline around letters that are also filled would stay behind as a shadow of the text box.
  const twin = (a: SlideRun, b: SlideRun) => a.text === b.text && Math.hypot(a.x - b.x, a.y - b.y) < a.size * 0.12;
  for (const g of outlines) if (g.runs.length && g.runs.every(o => runs.some(r => twin(r, o)))) for (const i of g.ops) skip.add(i);
  // Letters drawn twice (to look bolder) need only one text box.
  return { runs: runs.filter((r, i) => !runs.some((o, k) => k > i && twin(o, r))), skip, hidden };
}

export interface BoxRun extends SlideRun { /** 1 raised, -1 lowered */ shift: number }
export interface BoxLine { runs: BoxRun[]; x: number; right: number; y: number; size: number }
export interface TextBox { lines: BoxLine[]; angle: number; align: 'l' | 'ctr' | 'r'; x: number; right: number; /** distance between lines, 0 for a single one */ step: number; /** how far the first line starts to the right */ indent: number; size: number }

const sameLook = (a: SlideRun, b: SlideRun) => a.color === b.color && a.font === b.font && a.bold === b.bold && a.italic === b.italic && Math.abs(a.size - b.size) < 0.3 && Math.abs(a.alpha - b.alpha) < 0.02;

/** Put runs together to lines and lines to text boxes. Places in a box are measured along its own direction. */
export function toBoxes(runs: SlideRun[]): TextBox[] {
  const angles = new Map<number, BoxRun[]>();
  for (const r of runs) {
    const angle = Math.round(r.angle * 2) / 2 || 0, k = (-angle * Math.PI) / 180, c = Math.cos(k), n = Math.sin(k);
    (angles.get(angle) ?? angles.set(angle, []).get(angle)!).push({ ...r, x: r.x * c - r.y * n, y: r.x * n + r.y * c, shift: 0 });
  }
  const out: TextBox[] = [];
  for (const [angle, list] of angles) {
    const lines: BoxLine[] = [];
    // Bigger letters first, so that raised numbers find the line they belong to.
    for (const r of [...list].sort((a, b) => Math.round(b.size) - Math.round(a.size) || a.y - b.y || a.x - b.x)) {
      const near = (l: BoxLine) => (r.x >= l.x ? r.x - l.right : l.x - (r.x + r.width));
      const line = lines.filter(l => { const small = r.size < l.size * 0.8; return Math.abs(r.y - l.y) < l.size * (small ? 0.55 : 0.12) && near(l) < Math.max(l.size, r.size) * (small ? 0.3 : 0.9) && near(l) > -l.size * 0.4 - (r.x > l.x && r.x < l.right ? Infinity : 0); })
        .sort((a, b) => near(a) - near(b))[0];
      if (!line) { lines.push({ runs: [r], x: r.x, right: r.x + r.width, y: r.y, size: r.size }); continue; }
      if (r.size < line.size * 0.8 && Math.abs(r.y - line.y) > line.size * 0.08) { r.shift = r.y < line.y ? 1 : -1; r.size = line.size; }
      line.runs.push(r); line.x = Math.min(line.x, r.x); line.right = Math.max(line.right, r.x + r.width);
    }
    // Pieces can also meet once the text between them has been added.
    lines.sort((a, b) => a.y - b.y || a.x - b.x);
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i], b = lines[j], gap = Math.max(b.x - a.right, a.x - b.right);
      if (Math.abs(a.y - b.y) < a.size * 0.12 && Math.abs(a.size - b.size) < a.size * 0.5 && gap < Math.max(a.size, b.size) * 0.9) {
        a.runs.push(...b.runs); a.x = Math.min(a.x, b.x); a.right = Math.max(a.right, b.right); a.size = Math.max(a.size, b.size); lines.splice(j, 1); j = i;
      }
    }
    for (const l of lines) {
      const joined: BoxRun[] = [];
      let end = 0;
      for (const r of l.runs.sort((a, b) => a.x - b.x)) {
        const p = joined[joined.length - 1], space = p && r.x - end > r.size * 0.15 && !/\s$/.test(p.text) ? ' ' : '';
        if (p && p.shift === r.shift && sameLook(p, r)) { p.text += space + r.text; p.width = r.x + r.width - p.x; } else { if (p) p.text += space; joined.push(r); }
        end = r.x + r.width;
      }
      l.runs = joined;
    }
    const boxes: TextBox[] = [];
    for (const l of lines.sort((a, b) => a.y - b.y || a.x - b.x)) {
      const tol = l.size * 0.15;
      const fits = (b: TextBox): TextBox['align'] | 'indent' | null => {
        const p = b.lines[b.lines.length - 1], step = l.y - p.y;
        if (Math.abs(p.size - l.size) > l.size * 0.06 || step < l.size * 0.8 || step > l.size * 2 || (b.step && Math.abs(step - b.step) > l.size * 0.12)) return null;
        const how: (TextBox['align'] | 'indent')[] = [];
        if (Math.abs(l.x - p.x) < tol) how.push('l');
        if (Math.abs(l.x + l.right - p.x - p.right) < tol * 2) how.push('ctr');
        if (b.lines.length === 1 && p.x - l.x > l.size * 0.5 && p.x - l.x < l.size * 4 && p.right > l.right - l.size * 4) how.push('indent');
        if (Math.abs(l.right - p.right) < tol) how.push('r');
        return b.lines.length > 1 ? (how.includes(b.align) ? b.align : null) : how[0] ?? null;
      };
      const box = boxes.find(b => fits(b));
      if (!box) { boxes.push({ lines: [l], angle, align: 'l', x: l.x, right: l.right, step: 0, indent: 0, size: l.size }); continue; }
      const how = fits(box)!;
      if (how === 'indent') box.indent = box.x - l.x; else box.align = how;
      box.step ||= l.y - box.lines[0].y;
      box.lines.push(l); box.x = Math.min(box.x, l.x); box.right = Math.max(box.right, l.right);
    }
    out.push(...boxes);
  }
  return out;
}
