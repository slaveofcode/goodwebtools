/**
 * Mind map: an immutable tree, an automatic layout with branches left and right
 * of the centre, and SVG, JSON and Markdown outline files. Pure; the caller
 * passes the text measure.
 */
export interface MapNode { id: string; text: string; children: MapNode[]; side?: 'l' | 'r'; folded?: boolean }
export type Measure = (text: string, size: number, bold: boolean) => number;
export type Direction = 'both' | 'right';
export interface Box { id: string; parent: string | null; depth: number; x: number; y: number; w: number; h: number; lines: string[]; size: number; bold: boolean; color: string; left: boolean; hidden: number }
export interface Layout { boxes: Box[]; edges: { id: string; d: string; color: string; width: number }[]; x: number; y: number; w: number; h: number }

export const MAX_NODES = 2000;
const MAX_DEPTH = 60;
export const COLORS = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#4d7c0f'];
export const FONT = 'Helvetica, Arial, sans-serif';

let seq = 0;
export const newId = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`;
export const node = (text: string, id = newId()): MapNode => ({ id, text, children: [] });

// ---------------------------------------------------------------- tree
export function find(t: MapNode, id: string): MapNode | null {
  if (t.id === id) return t;
  for (const c of t.children) { const f = find(c, id); if (f) return f; }
  return null;
}
export function parentOf(t: MapNode, id: string): MapNode | null {
  for (const c of t.children) { if (c.id === id) return t; const f = parentOf(c, id); if (f) return f; }
  return null;
}
export const countNodes = (t: MapNode): number => 1 + t.children.reduce((a, c) => a + countNodes(c), 0);
export const isInside = (t: MapNode, outer: string, id: string) => { const o = find(t, outer); return !!o && !!find(o, id); };

/** Copy of the tree with one node changed; the same object when nothing changed. */
function edit(t: MapNode, id: string, f: (n: MapNode) => MapNode): MapNode {
  if (t.id === id) return f(t);
  let hit = false;
  const children = t.children.map(c => { const e = hit ? c : edit(c, id, f); if (e !== c) hit = true; return e; });
  return hit ? { ...t, children } : t;
}
const leaves = (n: MapNode): number => (n.folded || !n.children.length ? 1 : n.children.reduce((a, c) => a + leaves(c), 0));
const lighter = (root: MapNode): 'l' | 'r' => {
  const w = { l: 0, r: 0 };
  for (const c of root.children) w[c.side ?? 'r'] += leaves(c);
  return w.r <= w.l ? 'r' : 'l';
};
const forLevel = (n: MapNode, side?: 'l' | 'r'): MapNode => { const { side: _old, ...rest } = n; return side ? { ...rest, side } : rest; };

export const setText = (t: MapNode, id: string, text: string) => edit(t, id, n => (n.text === text ? n : { ...n, text }));
export const setFolded = (t: MapNode, id: string, folded: boolean) => edit(t, id, n => (id === t.id || !n.children.length ? n : { ...n, folded }));
export const addChild = (t: MapNode, parent: string, child: MapNode) =>
  edit(t, parent, n => ({ ...n, folded: undefined, children: [...n.children, forLevel(child, parent === t.id ? lighter(t) : undefined)] }));
export function addSibling(t: MapNode, id: string, sibling: MapNode): MapNode {
  const p = parentOf(t, id);
  if (!p) return t;
  return edit(t, p.id, n => {
    const i = n.children.findIndex(c => c.id === id), s = forLevel(sibling, p.id === t.id ? n.children[i].side ?? 'r' : undefined);
    return { ...n, children: [...n.children.slice(0, i + 1), s, ...n.children.slice(i + 1)] };
  });
}
export function remove(t: MapNode, id: string): MapNode {
  const p = parentOf(t, id);
  return p ? edit(t, p.id, n => ({ ...n, children: n.children.filter(c => c.id !== id) })) : t;
}
export function moveTo(t: MapNode, id: string, target: string): MapNode {
  const moving = find(t, id);
  if (!moving || id === t.id || !find(t, target) || isInside(t, id, target) || parentOf(t, id)!.id === target) return t;
  return addChild(remove(t, id), target, moving);
}
/** Swap with the previous or next branch at the same level (and side of the map). */
export function shift(t: MapNode, id: string, by: -1 | 1): MapNode {
  const p = parentOf(t, id);
  if (!p) return t;
  const i = p.children.findIndex(c => c.id === id), side = p.children[i].side;
  let j = i + by;
  while (p.children[j] && p.children[j].side !== side) j += by;
  if (!p.children[j]) return t;
  const children = [...p.children];
  [children[i], children[j]] = [children[j], children[i]];
  return edit(t, p.id, n => ({ ...n, children }));
}

// ---------------------------------------------------------------- layout
export function wrap(text: string, size: number, max: number, measure: Measure, bold = false): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (let word of para.split(/\s+/).filter(Boolean)) {
      if (measure(line ? `${line} ${word}` : word, size, bold) <= max) { line = line ? `${line} ${word}` : word; continue; }
      if (line) { out.push(line); line = ''; }
      while (measure(word, size, bold) > max && [...word].length > 1) {
        const chars = [...word];
        let k = chars.length - 1;
        while (k > 1 && measure(chars.slice(0, k).join(''), size, bold) > max) k--;
        out.push(chars.slice(0, k).join('')); word = chars.slice(k).join('');
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}

const STYLE = [{ size: 20, bold: true, max: 260, px: 18, py: 14 }, { size: 16, bold: true, max: 220, px: 12, py: 9 }, { size: 14, bold: false, max: 240, px: 8, py: 5 }];
const GAP_X = 48, GAP_Y = 12, LINE = 1.25;
const r1 = (n: number) => Math.round(n * 10) / 10;

export function layout(root: MapNode, measure: Measure, direction: Direction = 'both'): Layout {
  const boxes: Box[] = [], edges: Layout['edges'] = [];
  interface Sized { n: MapNode; lines: string[]; w: number; h: number; total: number; kids: Sized[]; depth: number }
  const sizeOf = (n: MapNode, depth: number): Sized => {
    const s = STYLE[Math.min(depth, 2)], lines = wrap(n.text || ' ', s.size, s.max, measure, s.bold);
    const w = Math.max(24, ...lines.map(l => measure(l, s.size, s.bold))) + s.px * 2, h = lines.length * s.size * LINE + s.py * 2;
    const kids = depth === 0 || n.folded ? [] : n.children.map(c => sizeOf(c, depth + 1));
    return { n, lines, w, h, kids, depth, total: Math.max(h, stack(kids)) };
  };
  const stack = (k: Sized[]) => k.reduce((a, c) => a + c.total, 0) + Math.max(0, k.length - 1) * GAP_Y;
  const put = (s: Sized, x: number, cy: number, left: boolean, parent: Box | null, color: string) => {
    const st = STYLE[Math.min(s.depth, 2)];
    const box: Box = { id: s.n.id, parent: parent?.id ?? null, depth: s.depth, x: r1(x), y: r1(cy - s.h / 2), w: r1(s.w), h: r1(s.h), lines: s.lines, size: st.size, bold: st.bold, color, left, hidden: s.n.folded ? countNodes(s.n) - 1 : 0 };
    boxes.push(box);
    if (parent) {
      const x1 = left ? parent.x : parent.x + parent.w, y1 = parent.y + parent.h / 2, x2 = left ? box.x + box.w : box.x, m = (x1 + x2) / 2;
      edges.push({ id: box.id, d: `M${r1(x1)} ${r1(y1)}C${r1(m)} ${r1(y1)} ${r1(m)} ${r1(cy)} ${r1(x2)} ${r1(cy)}`, color, width: s.depth === 1 ? 4 : 2 });
    }
    column(s.kids, left ? box.x - GAP_X : box.x + box.w + GAP_X, cy, left, box, () => color);
  };
  const column = (kids: Sized[], x: number, cy: number, left: boolean, parent: Box, color: (s: Sized) => string) => {
    let y = cy - stack(kids) / 2;
    for (const k of kids) { put(k, left ? x - k.w : x, y + k.total / 2, left, parent, color(k)); y += k.total + GAP_Y; }
  };
  const c = sizeOf(root, 0);
  put(c, -c.w / 2, 0, false, null, '#111111');
  const branches = root.children.map(n => sizeOf(n, 1)), isLeft = (s: Sized) => direction === 'both' && s.n.side === 'l';
  const color = (s: Sized) => COLORS[root.children.indexOf(s.n) % COLORS.length], centre = boxes[0];
  column(branches.filter(s => !isLeft(s)), centre.x + centre.w + GAP_X * 1.4, 0, false, centre, color);
  column(branches.filter(isLeft), centre.x - GAP_X * 1.4, 0, true, centre, color);
  const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
  return { boxes, edges, x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y };
}

/** The node an arrow key goes to, by how the map looks. */
export function neighbour(l: Layout, id: string, dir: 'left' | 'right' | 'up' | 'down'): string | null {
  const b = l.boxes.find(x => x.id === id);
  if (!b) return null;
  const mid = (x: Box) => x.y + x.h / 2;
  const nearest = (list: Box[]) => list.sort((p, q) => Math.abs(mid(p) - mid(b)) - Math.abs(mid(q) - mid(b)))[0]?.id ?? null;
  if (dir === 'left' || dir === 'right') {
    const outward = b.depth === 0 || (dir === 'left') === b.left;
    return outward ? nearest(l.boxes.filter(x => x.parent === id && (b.depth > 0 || x.left === (dir === 'left')))) : b.parent;
  }
  return nearest(l.boxes.filter(x => x.id !== id && x.depth === b.depth && x.left === b.left && (dir === 'up' ? mid(x) < mid(b) : mid(x) > mid(b))));
}

// ---------------------------------------------------------------- files
// eslint-disable-next-line no-control-regex -- control characters are not allowed in XML
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function mapSvg(l: Layout, { background }: { background: string | null }): string {
  const pad = 32, vb = [l.x - pad, l.y - pad, l.w + pad * 2, l.h + pad * 2].map(r1);
  const bg = background ? `<rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="${background}"/>` : '';
  const edges = l.edges.map(e => `<path d="${e.d}" fill="none" stroke="${e.color}" stroke-width="${e.width}" stroke-linecap="round"/>`).join('');
  const boxes = l.boxes.map(b => {
    const fill = b.depth === 0 ? '#111111' : b.depth === 1 ? b.color : '#ffffff', ink = b.depth < 2 ? '#ffffff' : '#111111';
    const text = b.lines.map((t, i) => `<text x="${r1(b.x + b.w / 2)}" y="${r1(textY(b, i))}" text-anchor="middle" font-size="${b.size}"${b.bold ? ' font-weight="bold"' : ''} fill="${ink}">${esc(t)}</text>`).join('');
    return `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="6" fill="${fill}" stroke="${b.color}" stroke-width="2"/>${text}`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" width="100%"><g font-family="${FONT}">${bg}${edges}${boxes}</g></svg>`;
}
/** Baseline of line i in a box. */
export const textY = (b: Box, i: number) => b.y + b.h / 2 + (i - (b.lines.length - 1) / 2) * b.size * LINE + b.size * 0.35;

const flat = (s: string) => s.replace(/\s+/g, ' ').trim() || '…';
export function toOutline(t: MapNode): string {
  const walk = (n: MapNode, d: number): string[] => [`${'  '.repeat(d)}- ${flat(n.text)}`, ...n.children.flatMap(c => walk(c, d + 1))];
  return `# ${flat(t.text)}\n\n${t.children.flatMap(c => walk(c, 0)).join('\n')}\n`;
}
export function fromOutline(md: string): MapNode | null {
  const rows: { level: number; text: string }[] = [];
  let heading = 0;
  for (const raw of md.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const h = /^\s{0,3}(#{1,6})\s+(.*)$/.exec(raw);
    if (h) { heading = h[1].length; rows.push({ level: heading * 100, text: h[2].replace(/\s+#+$/, '').trim() }); continue; }
    const m = /^(\s*)(?:[-*+•]\s+|\d+[.)]\s+)?(.*)$/.exec(raw)!, indent = m[1].replace(/\t/g, '    ').length;
    // Text in a list sits below the heading it follows; indentation gives the level.
    rows.push({ level: heading * 100 + 1 + Math.min(98, indent), text: m[2].trim() });
  }
  if (!rows.length) return null;
  // One line above all others is the centre; without one the map gets an empty centre.
  const single = rows.slice(1).every(r => r.level > rows[0].level) || !/^\s*([-*+•#]|\d+[.)])\s/.test(md.replace(/^\s*\n/, ''));
  const root = node(single ? rows[0].text : '…');
  const path: { level: number; n: MapNode }[] = [{ level: single && rows.slice(1).every(r => r.level > rows[0].level) ? rows[0].level : -1, n: root }];
  for (const r of rows.slice(single ? 1 : 0).slice(0, MAX_NODES)) {
    while (path.length > 1 && path[path.length - 1].level >= r.level) path.pop();
    const n = node(r.text), top = path[path.length - 1];
    top.n.children.push(n);
    if (path.length < MAX_DEPTH) path.push({ level: r.level, n });
  }
  return balance(root);
}
/** Give every main branch a side: right first, then whichever is lighter. */
export function balance(root: MapNode): MapNode {
  let t: MapNode = { ...root, children: [] };
  for (const c of root.children) t = { ...t, children: [...t.children, forLevel(c, lighter(t))] };
  return t;
}

export const toJson = (t: MapNode) => JSON.stringify({ app: 'gwt-mind-map', version: 1, root: t }, null, 1);
export function cleanMap(raw: unknown): MapNode | null {
  const seen = new Set<string>();
  const walk = (v: unknown, depth: number): MapNode | null => {
    const o = v as Partial<MapNode> | null;
    if (!o || typeof o !== 'object' || typeof o.text !== 'string' || depth > MAX_DEPTH || seen.size >= MAX_NODES) return null;
    const id = typeof o.id === 'string' && o.id && !seen.has(o.id) ? o.id : newId();
    seen.add(id);
    const n: MapNode = { id, text: o.text.slice(0, 2000), children: (Array.isArray(o.children) ? o.children : []).map(c => walk(c, depth + 1)).filter((c): c is MapNode => !!c) };
    if (depth === 1) n.side = o.side === 'l' ? 'l' : 'r';
    if (o.folded === true && depth > 0 && n.children.length) n.folded = true;
    return n;
  };
  return walk(raw, 0);
}
export function fromJson(text: string): MapNode | null {
  try { return cleanMap((JSON.parse(text) as { root?: unknown })?.root); } catch { return null; }
}
