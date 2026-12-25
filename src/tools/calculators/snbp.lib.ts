/**
 * SNBP helpers: report-card averages and the school quota. Pure.
 * Rules from https://snpmb.id/snbp/informasi-umum and https://snpmb.id/jadwal-penting
 * (SNPMB 2027, read 25 December 2026). SNPMB publishes the percentages but not how
 * a fraction of a student is rounded, so slots are rounded down here and the UI says so.
 * There is deliberately no admission chance: every PTN sets its own weights.
 */

export const SOURCES = {
  rules: 'https://snpmb.id/snbp/informasi-umum',
  dates: 'https://snpmb.id/jadwal-penting',
};

export type Accreditation = 'A' | 'B' | 'C';
export const QUOTA_PERCENT: Record<Accreditation, number> = { A: 40, B: 30, C: 20 };
export const ERAPOR_BONUS = 5;

/** ISO dates; `to` only for ranges. */
export const SNBP_DATES: { id: 'quota' | 'dispute' | 'pdss' | 'account' | 'register' | 'result'; from: string; to?: string }[] = [
  { id: 'quota', from: '2026-12-29' },
  { id: 'dispute', from: '2026-12-29', to: '2027-01-15' },
  { id: 'pdss', from: '2027-01-04', to: '2027-02-01' },
  { id: 'account', from: '2027-01-13', to: '2027-02-16' },
  { id: 'register', from: '2027-02-02', to: '2027-02-16' },
  { id: 'result', from: '2027-03-30' },
];

export interface Subject { name: string; scores: (number | null)[] }

const mean = (v: number[]): number | null => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const nums = (v: (number | null | undefined)[]) => v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));

/** Averages over filled cells only; a blank cell is a subject not taught that semester. */
export function averages(subjects: Subject[], semesters: number) {
  const rows = subjects.map(s => Array.from({ length: semesters }, (_, i) => s.scores[i] ?? null));
  const all = nums(rows.flat());
  return {
    semesters: Array.from({ length: semesters }, (_, i) => mean(nums(rows.map(r => r[i])))),
    subjects: rows.map(r => mean(nums(r))),
    overall: mean(all),
    filled: all.length,
    empty: rows.length * semesters - all.length,
  };
}

/** Change between the first and the last filled semester; under half a point is "flat". */
export function trend(semesters: (number | null)[]): { from: number; to: number; change: number; dir: 'up' | 'down' | 'flat' } | null {
  const filled = semesters.flatMap((v, i) => (v === null ? [] : [{ v, i }]));
  if (filled.length < 2) return null;
  const a = filled[0], b = filled[filled.length - 1];
  const change = b.v - a.v;
  return { from: a.i + 1, to: b.i + 1, change, dir: Math.abs(change) < 0.5 ? 'flat' : change > 0 ? 'up' : 'down' };
}

/** A 0–100 score with a comma or dot; blank or "-" → null; anything else → NaN. */
export function parseScore(s: string): number | null {
  const v = s.trim();
  if (!v || /^[-–—]+$/.test(v)) return null;
  if (!/^\d+([.,]\d*)?$/.test(v)) return NaN;
  const n = Number(v.replace(',', '.'));
  return n <= 100 ? n : NaN;
}

export interface Pasted { subjects: Subject[]; skipped: string[]; badCells: number; extraCells: number }

const HEADER = /^(no\.?|nomor|mapel|mata pelajaran|pelajaran|subject|nama)$/i;

/** Read rows copied from a spreadsheet: subject name, then one score per semester. */
export function parsePaste(text: string, semesters: number): Pasted {
  const out: Pasted = { subjects: [], skipped: [], badCells: 0, extraCells: 0 };
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    let cells: string[];
    if (raw.includes('\t')) cells = raw.split('\t');
    else if (raw.includes(';')) cells = raw.split(';');
    else {
      // "Bahasa Inggris 80 81,5 82" — scores are the run of numbers that ends the line.
      const spaced = /^(.*?\D)\s+((?:\d+(?:[.,]\d+)?\s+)*\d+(?:[.,]\d+)?)\s*$/.exec(raw);
      cells = spaced && !/^[^,]*,/.test(spaced[1]) ? [spaced[1], ...spaced[2].split(/\s+/)] : raw.split(',');
    }
    cells = cells.map(c => c.trim());
    if (cells.length > 1 && HEADER.test(cells[0])) continue;
    if (/^\d+\.?$/.test(cells[0]) && cells.length > 2 && /[a-z]/i.test(cells[1])) cells.shift(); // row number
    const name = cells[0].replace(/^\d+[.)]\s*/, '');
    const values = cells.slice(1);
    while (values.length && !values[values.length - 1]) values.pop();
    if (!name || !values.length || !values.some(v => Number.isFinite(parseScore(v) ?? NaN))) { out.skipped.push(raw.trim()); continue; }
    out.extraCells += Math.max(0, values.length - semesters);
    const scores = Array.from({ length: semesters }, (_, i) => {
      const n = parseScore(values[i] ?? '');
      if (Number.isNaN(n)) { out.badCells++; return null; }
      return n;
    });
    out.subjects.push({ name, scores });
  }
  return out;
}

export function quota(students: number, accreditation: Accreditation, eRapor: boolean) {
  const percent = QUOTA_PERCENT[accreditation] + (eRapor ? ERAPOR_BONUS : 0);
  return { percent, exact: (students * percent) / 100, slots: Math.floor((students * percent) / 100) };
}

/** gap: places to spare when inside, places short when outside. */
export function rankCheck(rank: number, students: number, slots: number): { status: 'inside' | 'outside' | 'invalid'; gap: number } {
  if (!Number.isInteger(rank) || rank < 1 || rank > students) return { status: 'invalid', gap: 0 };
  return rank <= slots ? { status: 'inside', gap: slots - rank } : { status: 'outside', gap: rank - slots };
}
