/**
 * International Morse code (ITU-R M.1677-1): text ↔ code, timing and tone. Pure.
 * `! & ; _ $` are not in the ITU table but are widely used, so they are included.
 */

export const MORSE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--',
  N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', É: '..-..',
  1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', 0: '-----',
  '.': '.-.-.-', ',': '--..--', ':': '---...', '?': '..--..', "'": '.----.', '-': '-....-', '/': '-..-.', '(': '-.--.', ')': '-.--.-',
  '"': '.-..-.', '=': '-...-', '+': '.-.-.', '@': '.--.-.', '!': '-.-.--', '&': '.-...', ';': '-.-.-.', _: '..--.-', $: '...-..-',
};
/** Signs outside ITU-R M.1677-1. */
export const NON_ITU = new Set(['!', '&', ';', '_', '$']);

const REVERSE = new Map(Object.entries(MORSE).map(([k, v]) => [v, k]));

function codeFor(ch: string): string | null {
  const up = ch.toUpperCase();
  if (MORSE[up]) return MORSE[up];
  if ('‘’`´'.includes(ch)) return MORSE["'"];
  if ('“”'.includes(ch)) return MORSE['"'];
  if ('–—'.includes(ch)) return MORSE['-'];
  const base = up.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return MORSE[base] ?? null;
}

/** Letters are split by a space, words by " / ", lines are kept. */
export function encodeMorse(text: string): { morse: string; skipped: string[] } {
  const skipped = new Set<string>();
  const morse = text.normalize('NFC').split(/\r?\n/).map(line =>
    line.trim().split(/\s+/).map(word =>
      Array.from(word).flatMap(ch => {
        const c = codeFor(ch);
        if (c === null) skipped.add(ch);
        return c === null ? [] : [c];
      }).join(' '),
    ).filter(Boolean).join(' / '),
  ).join('\n');
  return { morse: morse.trim() ? morse : '', skipped: [...skipped] };
}

const normalise = (s: string) => s.replace(/…/g, '...').replace(/[·•∙●*]/g, '.').replace(/[−–—‐‑_]/g, '-');

/** Unknown groups become U+FFFD and are listed. */
export function decodeMorse(code: string): { text: string; unknown: string[] } {
  const unknown = new Set<string>();
  const text = normalise(code).split(/\r?\n/).map(line =>
    line.trim().split(/\s*[/|]\s*|\s{3,}/).map(word =>
      word.split(/\s+/).filter(Boolean).map(g => {
        const ch = REVERSE.get(g);
        if (!ch) unknown.add(g);
        return ch ?? '\uFFFD';
      }).join(''),
    ).filter(Boolean).join(' '),
  ).join('\n');
  return { text: text.trim() ? text : '', unknown: [...unknown] };
}

export function looksLikeMorse(s: string): boolean {
  return /[.-]/.test(normalise(s)) && /^[.\-/|\s]+$/.test(normalise(s));
}

export interface Tick { on: boolean; ms: number }
export interface Speed {
  /** Speed of each letter, in words per minute (PARIS). */
  wpm: number;
  /** Overall speed with longer gaps (Farnsworth); ignored when not slower than wpm. */
  spacingWpm?: number;
}

/** Key down/up times for a code string: dot 1 unit, dash 3, gaps 1 / 3 / 7. */
export function morseTimeline(morse: string, { wpm, spacingWpm }: Speed): Tick[] {
  const unit = 1200 / wpm;
  // ARRL Farnsworth: of PARIS' 50 units, 31 belong to the letters and 19 to the gaps between them.
  const gap = spacingWpm && spacingWpm < wpm ? (60_000 / spacingWpm - 31 * unit) / 19 : unit;
  const out: Tick[] = [];
  const words = morse.trim().split(/\s*[/\n]\s*/).filter(Boolean);
  words.forEach((word, w) => {
    if (w) out.push({ on: false, ms: 7 * gap });
    word.split(/\s+/).forEach((letter, l) => {
      if (l) out.push({ on: false, ms: 3 * gap });
      Array.from(letter).forEach((sign, i) => {
        if (i) out.push({ on: false, ms: unit });
        out.push({ on: true, ms: sign === '-' ? 3 * unit : unit });
      });
    });
  });
  return out;
}

export const morseDuration = (ticks: Tick[]): number => ticks.reduce((n, t) => n + t.ms, 0);

/** The tone as samples, with 5 ms fades so the key does not click. */
export function renderMorse(ticks: Tick[], { hz, sampleRate, volume = 0.8 }: { hz: number; sampleRate: number; volume?: number }): Float32Array {
  const out = new Float32Array(Math.round((morseDuration(ticks) / 1000) * sampleRate));
  let at = 0;
  for (const t of ticks) {
    const from = Math.round((at / 1000) * sampleRate);
    at += t.ms;
    if (!t.on) continue;
    const to = Math.min(out.length, Math.round((at / 1000) * sampleRate));
    const fade = Math.max(1, Math.min(0.005 * sampleRate, (to - from) / 2));
    for (let i = from; i < to; i++) {
      const edge = Math.min(1, (i - from) / fade, (to - 1 - i) / fade);
      out[i] = volume * Math.sin(Math.PI / 2 * edge) ** 2 * Math.sin((2 * Math.PI * hz * (i - from)) / sampleRate);
    }
  }
  return out;
}
