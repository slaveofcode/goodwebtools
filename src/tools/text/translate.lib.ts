// Offline translation helpers (English ⇄ Indonesian). The models run on the
// device (transformers.js, Marian/OPUS-MT); this module only prepares text:
// it splits it into sentence-sized pieces the models handle well and puts the
// translations back with the original spacing.

export type Direction = 'en-id' | 'id-en';

export const MODELS: Record<Direction, string> = {
  'en-id': 'Xenova/opus-mt-en-id',
  'id-en': 'Xenova/opus-mt-id-en',
};

/** Longest piece sent to the model at once (characters; well under its 512-token limit). */
export const MAX_CHUNK = 400;

export interface Piece { text: string; after: string }

function splitLong(sentence: string): string[] {
  if (sentence.length <= MAX_CHUNK) return [sentence];
  const out: string[] = [];
  let cur = '';
  // Prefer breaking after commas/semicolons, then at spaces.
  const tokens = sentence.split(/(?<=[,;:])\s+|\s+/);
  for (const tok of tokens) {
    if (cur && (cur + ' ' + tok).length > MAX_CHUNK) { out.push(cur); cur = tok; } else cur = cur ? `${cur} ${tok}` : tok;
    while (cur.length > MAX_CHUNK) { out.push(cur.slice(0, MAX_CHUNK)); cur = cur.slice(MAX_CHUNK); }
  }
  if (cur) out.push(cur);
  return out;
}

/** Split text into sentence pieces; `after` is the whitespace that followed each piece. */
export function splitForTranslation(text: string): Piece[] {
  const pieces: Piece[] = [];
  const re = /[^.!?。\n]+(?:[.!?。]+["'”’)\]]*)?|\n/g;
  const raw: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) raw.push(m[0]);
  // Rebuild sentences with the whitespace that follows them.
  const src = text;
  let pos = 0;
  for (const chunk of raw) {
    const at = src.indexOf(chunk, pos);
    pos = at + chunk.length;
    const trimmed = chunk.trim();
    if (!trimmed) {
      if (pieces.length) pieces[pieces.length - 1].after += chunk;
      continue;
    }
    const lead = chunk.slice(0, chunk.indexOf(trimmed));
    if (lead && pieces.length) pieces[pieces.length - 1].after += lead;
    const trail = chunk.slice(chunk.indexOf(trimmed) + trimmed.length);
    const parts = splitLong(trimmed);
    parts.forEach((p, k) => pieces.push({ text: p, after: k < parts.length - 1 ? ' ' : trail }));
  }
  // Normalise: the last piece has nothing after it.
  if (pieces.length) pieces[pieces.length - 1].after = pieces[pieces.length - 1].after.replace(/\s+$/, '');
  // Collapse runs of whitespace in `after` to what was really between pieces.
  return pieces.map(p => ({ ...p, after: p.after.includes('\n') ? p.after.replace(/[^\n]/g, '') : p.after ? ' ' : '' }));
}

/** Put translated pieces back together with the original spacing. */
export function joinTranslation(pieces: Piece[], translated: string[]): string {
  return pieces.map((p, i) => (translated[i] ?? '').trim() + p.after).join('');
}

const ID_WORDS = new Set(['yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'dengan', 'untuk', 'tidak', 'saya', 'anda', 'kami', 'kita', 'akan', 'sudah', 'bisa', 'ada', 'pada', 'adalah', 'juga', 'karena', 'atau', 'sedang', 'dalam', 'mereka', 'apa', 'bagaimana', 'lebih', 'harus', 'belum', 'sangat', 'kalau', 'jika', 'tetapi', 'tapi', 'buat', 'membuat', 'dipakai', 'oleh', 'sebagai', 'setelah']);
const EN_WORDS = new Set(['the', 'and', 'to', 'of', 'a', 'in', 'is', 'it', 'that', 'for', 'on', 'with', 'as', 'was', 'are', 'be', 'this', 'have', 'not', 'you', 'i', 'my', 'we', 'they', 'but', 'or', 'from', 'at', 'by', 'an', 'will', 'can', 'what', 'how', 'am', 'learning', 'works', 'build', 'there', 'their', 'which', 'would', 'should', 'has']);

/** 'en' or 'id' when the text clearly reads as one of them (common-word count), else null. */
export function guessLanguage(text: string): 'en' | 'id' | null {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.length < 3) return null;
  let id = 0, en = 0;
  for (const w of words) { if (ID_WORDS.has(w)) id++; if (EN_WORDS.has(w)) en++; }
  if (id + en < 2) return null;
  return id > en ? 'id' : en > id ? 'en' : null;
}
