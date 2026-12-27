/** Kanban board: columns of cards. Pure; every change returns a new board. */
export const LABELS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] as const;
export type Label = (typeof LABELS)[number];
export interface KCard { id: string; title: string; note: string; labels: Label[]; due: string }
export interface Column { id: string; title: string; cards: KCard[] }
export interface Board { columns: Column[]; labels: Partial<Record<Label, string>> }
export type Step = 'up' | 'down' | 'left' | 'right';
export const MAX_CARDS = 2000;

let n = 0;
export const uid = () => `k${Date.now().toString(36)}${(n++).toString(36)}`;
export const newCard = (title: string): KCard => ({ id: uid(), title, note: '', labels: [], due: '' });

const mapCol = (b: Board, id: string, f: (c: Column) => Column): Board => ({ ...b, columns: b.columns.map(c => (c.id === id ? f(c) : c)) });
export function cardAt(b: Board, id: string): { col: number; row: number } | null {
  for (let col = 0; col < b.columns.length; col++) { const row = b.columns[col].cards.findIndex(c => c.id === id); if (row >= 0) return { col, row }; }
  return null;
}
export const addCard = (b: Board, column: string, card: KCard) => mapCol(b, column, c => ({ ...c, cards: [...c.cards, card] }));
export const updateCard = (b: Board, id: string, p: Partial<Omit<KCard, 'id'>>): Board => ({ ...b, columns: b.columns.map(c => (c.cards.some(k => k.id === id) ? { ...c, cards: c.cards.map(k => (k.id === id ? { ...k, ...p } : k)) } : c)) });
export const removeCard = (b: Board, id: string): Board => ({ ...b, columns: b.columns.map(c => (c.cards.some(k => k.id === id) ? { ...c, cards: c.cards.filter(k => k.id !== id) } : c)) });

/** `index` is the place among the other cards of that column. */
export function moveCard(b: Board, id: string, column: string, index: number): Board {
  const at = cardAt(b, id);
  if (!at || !b.columns.some(c => c.id === column)) return b;
  const card = b.columns[at.col].cards[at.row];
  return mapCol(removeCard(b, id), column, c => { const i = Math.max(0, Math.min(index, c.cards.length)); return { ...c, cards: [...c.cards.slice(0, i), card, ...c.cards.slice(i)] }; });
}
export function nudge(b: Board, id: string, step: Step): Board {
  const at = cardAt(b, id);
  if (!at) return b;
  if (step === 'up' || step === 'down') {
    const to = at.row + (step === 'up' ? -1 : 1);
    return to < 0 || to >= b.columns[at.col].cards.length ? b : moveCard(b, id, b.columns[at.col].id, to);
  }
  const col = b.columns[at.col + (step === 'left' ? -1 : 1)];
  return col ? moveCard(b, id, col.id, at.row) : b;
}

export const addColumn = (b: Board, title: string): Board => ({ ...b, columns: [...b.columns, { id: uid(), title, cards: [] }] });
export const renameColumn = (b: Board, id: string, title: string) => mapCol(b, id, c => ({ ...c, title }));
export const removeColumn = (b: Board, id: string): Board => ({ ...b, columns: b.columns.filter(c => c.id !== id) });
export function moveColumn(b: Board, id: string, by: -1 | 1): Board {
  const i = b.columns.findIndex(c => c.id === id), j = i + by;
  if (i < 0 || !b.columns[j]) return b;
  const columns = [...b.columns];
  [columns[i], columns[j]] = [columns[j], columns[i]];
  return { ...b, columns };
}

const isDate = (s: unknown): s is string => {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; // 31 February rolls over
};
export function dueState(due: string, today: string): 'late' | 'today' | 'soon' | 'later' | null {
  if (!isDate(due)) return null;
  const days = Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000);
  return days < 0 ? 'late' : days === 0 ? 'today' : days <= 3 ? 'soon' : 'later';
}

export const toJson = (b: Board) => JSON.stringify({ app: 'gwt-kanban', version: 1, board: b }, null, 1);
export function cleanBoard(raw: unknown): Board | null {
  const o = raw as Partial<Board> | null;
  if (!o || typeof o !== 'object' || !Array.isArray(o.columns)) return null;
  const seen = new Set<string>(), id = (v: unknown) => { const x = typeof v === 'string' && v && !seen.has(v) ? v : uid(); seen.add(x); return x; };
  let count = 0;
  const columns = o.columns.filter(c => c && typeof c === 'object').slice(0, 50).map((c): Column => ({
    id: id(c.id), title: String(c.title ?? '').slice(0, 200),
    cards: (Array.isArray(c.cards) ? c.cards : []).filter(k => k && typeof k === 'object' && typeof k.title === 'string' && count++ < MAX_CARDS).map(k => ({
      id: id(k.id), title: k.title.slice(0, 500), note: typeof k.note === 'string' ? k.note.slice(0, 20_000) : '',
      labels: LABELS.filter(l => Array.isArray(k.labels) && k.labels.includes(l)), due: isDate(k.due) ? k.due : '',
    })),
  }));
  if (!columns.length) return null;
  const labels: Board['labels'] = {};
  for (const l of LABELS) { const v = o.labels?.[l]; if (typeof v === 'string' && v) labels[l] = v.slice(0, 40); }
  return { columns, labels };
}
export function fromJson(text: string): Board | null {
  try { return cleanBoard((JSON.parse(text) as { board?: unknown })?.board); } catch { return null; }
}

/** Quote for CSV; a leading = + - @ would run as a formula in a spreadsheet. */
const cell = (s: string) => { const v = /^[=+\-@\t]/.test(s) ? `'${s}` : s; return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
export const boardCsv = (b: Board, head: string[]) =>
  [head, ...b.columns.flatMap(c => c.cards.map(k => [c.title, k.title, k.labels.map(l => b.labels[l] || l).join('; '), k.due, k.note]))].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
