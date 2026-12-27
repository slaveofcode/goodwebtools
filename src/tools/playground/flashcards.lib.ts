/**
 * Flashcards with spaced repetition in the style of the public SM-2 method: a
 * card you know waits longer each time, one you forget comes back today. Pure;
 * days are whole local calendar days.
 */
import { parseTable } from '@/tools/documents/table-paste.lib';

export interface Card { id: string; front: string; back: string; ease: number; interval: number; due: number; reps: number; lapses: number }
export interface Deck { id: string; name: string; cards: Card[] }
export type Grade = 'again' | 'hard' | 'good' | 'easy';
export const GRADES: Grade[] = ['again', 'hard', 'good', 'easy'];
export const NEW_PER_SESSION = 20;
export const MAX_CARDS = 5000;
const MAX_INTERVAL = 3650;

let counter = 0;
export const uid = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const newCard = (front: string, back: string): Card => ({ id: uid(), front, back, ease: 2.5, interval: 0, due: 0, reps: 0, lapses: 0 });

/** Local calendar day as a whole number, so a card is due from midnight. */
export const dayNumber = (now: number) => Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / 86_400_000);

export function grade(c: Card, g: Grade, today: number): Card {
  if (g === 'again') return { ...c, ease: Math.max(1.3, round2(c.ease - 0.2)), interval: 0, due: today, reps: 0, lapses: c.lapses + (c.reps ? 1 : 0) };
  const ease = Math.max(1.3, round2(c.ease + { hard: -0.15, good: 0, easy: 0.15 }[g]));
  const first = { hard: 1, good: 1, easy: 4 }[g], second = { hard: 2, good: 3, easy: 6 }[g];
  const next = c.reps === 0 ? first : c.reps === 1 && c.interval <= 1 ? second
    : Math.max(c.interval + 1, Math.round(c.interval * { hard: 1.2, good: c.ease, easy: c.ease * 1.3 }[g]));
  const interval = Math.min(MAX_INTERVAL, next);
  return { ...c, ease, interval, due: today + interval, reps: c.reps + 1 };
}
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Days until the card returns, for each answer. */
export const nextIntervals = (c: Card, today: number) => Object.fromEntries(GRADES.map(g => [g, grade(c, g, today).interval])) as Record<Grade, number>;

const isNew = (c: Card) => c.reps === 0 && c.lapses === 0 && c.due === 0;
export function countDue(d: Deck, today: number) {
  let due = 0, fresh = 0;
  for (const c of d.cards) if (isNew(c)) fresh++; else if (c.due <= today) due++;
  return { due, fresh };
}
/** Cards for one session: everything due (oldest first), then a few new ones. */
export function studyQueue(d: Deck, today: number, maxNew: number): Card[] {
  return [...d.cards.filter(c => !isNew(c) && c.due <= today).sort((a, b) => a.due - b.due), ...d.cards.filter(isNew).slice(0, maxNew)];
}

export function shuffle<T>(list: T[], rnd: () => number = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const HEAD = /^(front|depan|question|pertanyaan|term|istilah|soal|word|kata)$/i, HEAD_BACK = /^(back|belakang|answer|jawaban|definition|definisi|arti|meaning|translation|terjemahan)$/i;
/** Pairs from pasted text: spreadsheet cells, CSV, or lines such as "house = rumah". */
export function parseCards(text: string): [string, string][] {
  let rows = parseTable(text);
  if (rows.length && rows.every(r => r.length < 2)) {
    rows = text.split(/\r?\n/).map(l => { const m = /^(.+?)\s*(?:=|:|\s[-–—]\s)\s*(.+)$/.exec(l.trim()); return m ? [m[1].trim(), m[2].trim()] : []; });
  }
  if (rows[0] && HEAD.test(rows[0][0] ?? '') && HEAD_BACK.test(rows[0][1] ?? '')) rows = rows.slice(1);
  return rows.filter(r => r[0] && r[1]).slice(0, MAX_CARDS).map(r => [r[0], r[1]]);
}

const cell = (s: string) => `"${s.replace(/"/g, '""')}"`;
export const deckCsv = (d: Deck) => ['front,back', ...d.cards.map(c => `${cell(c.front)},${cell(c.back)}`)].join('\r\n') + '\r\n';
export const backupJson = (decks: Deck[]) => JSON.stringify({ app: 'gwt-flashcards', version: 1, decks }, null, 1);

export function cleanDecks(raw: unknown): Deck[] | null {
  if (!Array.isArray(raw)) return null;
  const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  return raw.filter(d => d && typeof d === 'object' && Array.isArray(d.cards)).map((d): Deck => ({
    id: typeof d.id === 'string' && d.id ? d.id : uid(), name: String(d.name ?? '').slice(0, 200) || 'Deck',
    cards: (d.cards as Partial<Card>[]).filter(c => c && typeof c === 'object' && typeof c.front === 'string' && typeof c.back === 'string' && c.front !== '').slice(0, MAX_CARDS).map(c => ({
      id: typeof c.id === 'string' && c.id ? c.id : uid(), front: c.front!, back: c.back!,
      ease: num(c.ease, 2.5, 1.3, 10), interval: num(c.interval, 0, 0, MAX_INTERVAL), due: num(c.due, 0, 0, 1e6), reps: num(c.reps, 0, 0, 1e6), lapses: num(c.lapses, 0, 0, 1e6),
    })),
  }));
}
export function readBackup(text: string): Deck[] | null {
  try { return cleanDecks((JSON.parse(text) as { decks?: unknown })?.decks); } catch { return null; }
}
