/**
 * Password strength by pattern, in the spirit of zxcvbn (Wheeler, USENIX Security
 * 2016): find words, keyboard runs, sequences, repeats and dates, then take the
 * cheapest way to build the password from them. Pure; nothing leaves the function.
 */
import { EN_ANSWERS, EN_EXTRA, ID_ANSWERS, ID_EXTRA } from '@/tools/games/wordguess.words';

/** Passwords people really use, worldwide and in Indonesia, roughly most common first. */
export const COMMON = `
123456 password 123456789 12345678 12345 qwerty 1234567 111111 123123 1234567890 abc123 000000 1234 iloveyou password1 qwerty123
sayang indonesia admin bismillah letmein welcome monkey dragon football rahasia anjing cinta 654321 666666 987654321 121212 888888 112233
sunshine princess baseball master shadow superman michael trustno1 qwertyuiop 1q2w3e4r 1q2w3e4r5t 1qaz2wsx zaq12wsx qazwsx asdfgh asdfghjkl
zxcvbn zxcvbnm passw0rd starwars hello freedom whatever charlie jordan hunter ranger buster soccer hockey killer george pepper summer winter
spring autumn ashley bailey access secret login user root test guest default changeme computer internet samsung google facebook instagram
whatsapp android iphone apple banana cookie chocolate flower lovely angel babygirl loveme forever family friends mother father brother sister
jesus blessed heaven batman spiderman pokemon naruto minecraft roblox fortnite valorant freefire mobilelegends liverpool arsenal chelsea
barcelona madrid juventus manchester persib persija arema garuda merdeka pancasila jakarta bandung surabaya semarang medan makassar yogyakarta
jogja malang denpasar bali jawa sunda minang aceh papua borneo sumatra kalimantan sulawesi alhamdulillah subhanallah allahuakbar astaghfirullah
assalamualaikum muhammad ramadhan ramadan mekkah madinah islam kristen yesus tuhan berkah semangat sukses bahagia keluarga sahabat selamanya
kucing kelinci harimau singa gajah doraemon upin sukamu akusayangkamu akucintakamu kamu selalu bodoamat gakada lupapassword katasandi sandi
masuk anjay ganteng cantik cantikku gantengku manis bunda ayah ibuku mamaku papaku sayangku cintaku mama papa istri suami anakku jomblo
bangsat goblok bajingan asdasd qweqwe qweasd qweasdzxc asdf qwer zxcv poiuy lkjhg mnbvc abcdef abcdefg abcd abcd1234 aaaaaa a123456 q1w2e3r4
q1w2e3 pass pass123 admin123 user123 test123 welcome1 ninja mustang jennifer jessica michelle daniel andrew joshua matthew robert thomas
anthony william nicole amanda hannah samantha elizabeth charles richard joseph david james john mary linda patricia barbara susan karen budi
andi agus dewi siti nur rina sari putri putra wati eko dwi tri adi yudi hendra rizky rizki dimas bayu fajar rini lestari indah ayu wulan
fitri yanti yuli nanda bagus arif ahmad ahmed ali hasan husein ibrahim yusuf ismail aisyah fatimah zahra nabila salsabila amelia maria kevin
ricky tommy rudi joko bambang sutrisno susanto santoso wijaya kusuma pratama saputra hidayat nugroho setiawan siregar simanjuntak nasution
tokopedia shopee gojek grab bca mandiri telkomsel indosat bri bni wifi guru sekolah kampus mahasiswa polisi tentara dokter kantor rumah motor
honda yamaha suzuki toyota ferrari porsche harley mercedes tennis golf guitar music rock metal purple orange yellow silver golden diamond
black white green blue red love baby honey money rich lucky happy smile magic power energy matrix legend gamer player system server oracle
cisco linux windows microsoft adobe amazon netflix youtube twitter tiktok spotify january february march april june july august september
october november december januari februari maret mei juni juli agustus oktober desember monday friday sunday senin selasa rabu kamis jumat sabtu
minggu correct horse battery staple
`.trim().split(/\s+/);

const RANK = new Map(COMMON.map((w, i) => [w, i + 1]));
/** Ordinary words are not passwords by themselves, so they cost as much as the whole list. */
const WORDS = new Set([...EN_ANSWERS, ...EN_EXTRA, ...ID_ANSWERS, ...ID_EXTRA]);
const WORD_GUESSES = WORDS.size;
const LONGEST = Math.max(...COMMON.map(w => w.length));

export type Kind = 'common' | 'word' | 'own' | 'repeat' | 'sequence' | 'keyboard' | 'year' | 'date' | 'random';
export interface Part { kind: Kind; token: string }
interface Match { from: number; to: number; kind: Kind; guesses: number }

export interface Analysis {
  /** Guesses needed when the characters outside any pattern are guessed cleverly (10 per place), or tried blindly. */
  low: number;
  high: number;
  /** 0 very weak … 4 very strong, from the low estimate. */
  score: 0 | 1 | 2 | 3 | 4;
  parts: Part[];
}

const LEET: Record<string, string> = { '4': 'a', '@': 'a', '8': 'b', '3': 'e', '6': 'g', '9': 'g', '1': 'i', '!': 'i', '|': 'l', '0': 'o', '5': 's', $: 's', '7': 't', '+': 't', '2': 'z' };
const unleet = (s: string, one: string) => Array.from(s, c => (c === '1' || c === '!' ? one : LEET[c] ?? c)).join('');
const flip = (s: string) => Array.from(s).reverse().join('');

function caseCost(token: string): number {
  const up = token.replace(/[^A-Z]/g, '').length;
  if (!up) return 1;
  if (/^[A-Z][^A-Z]*$/.test(token) || !/[a-z]/.test(token)) return 2;
  return 2 ** Math.min(up + 1, 10);
}

function wordMatches(pw: string, own: Set<string>): Match[] {
  const out: Match[] = [];
  const lower = pw.toLowerCase();
  const longest = Math.max(LONGEST, ...[...own].map(w => w.length));
  for (let i = 0; i < pw.length; i++) {
    for (let j = i + 3; j <= Math.min(pw.length, i + longest); j++) {
      const raw = lower.slice(i, j);
      const token = pw.slice(i, j);
      const forms: [string, number][] = [[raw, 1]];
      const swaps = Array.from(raw).filter(c => LEET[c]).length;
      if (swaps && swaps < raw.length) for (const one of ['i', 'l']) forms.push([unleet(raw, one), 2 ** Math.min(swaps, 6)]);
      let best: Match | null = null;
      for (const [form, cost] of forms) for (const [word, back] of [[form, 1], [flip(form), 2]] as [string, number][]) {
        const kind: Kind | null = own.has(word) ? 'own' : RANK.has(word) ? 'common' : WORDS.has(word) ? 'word' : null;
        if (!kind) continue;
        const guesses = (kind === 'own' ? own.size : kind === 'common' ? RANK.get(word)! : WORD_GUESSES) * cost * back * caseCost(token);
        if (!best || guesses < best.guesses) best = { from: i, to: j, kind, guesses };
      }
      if (best) out.push(best);
    }
  }
  return out;
}

function sequenceMatches(pw: string): Match[] {
  const out: Match[] = [];
  const cls = (c: string) => (/\d/.test(c) ? 10 : /[a-z]/i.test(c) ? 26 : 0);
  for (let i = 0; i < pw.length - 2;) {
    const step = pw.charCodeAt(i + 1) - pw.charCodeAt(i);
    let j = i + 1;
    while (j < pw.length && Math.abs(step) === 1 && cls(pw[j]) && cls(pw[j]) === cls(pw[i]) && pw.charCodeAt(j) - pw.charCodeAt(j - 1) === step) j++;
    if (j - i >= 3) {
      out.push({ from: i, to: j, kind: 'sequence', guesses: ('a1zAZ09'.includes(pw[i]) ? 4 : cls(pw[i])) * (step < 0 ? 2 : 1) * (j - i) });
      i = j - 1;
    } else i++;
  }
  return out;
}

const ROWS = ['`1234567890-=', ' qwertyuiop[]\\', ' asdfghjkl;\'', ' zxcvbnm,./'];
const SHIFTED: Record<string, string> = Object.fromEntries(Array.from('~!@#$%^&*()_+{}|:"<>?').map((c, i) => [c, '`1234567890-=[]\\;\',./'[i]]));
const KEYS = new Map(ROWS.flatMap((row, y) => Array.from(row).flatMap((c, x) => (c === ' ' ? [] : [[c, { x: x + y * 0.5 - (y > 1 ? 0.25 * (y - 1) : 0), y }] as const]))));

function keyboardMatches(pw: string): Match[] {
  const out: Match[] = [];
  const keys = Array.from({ length: pw.length }, (_, i) => KEYS.get(SHIFTED[pw[i]] ?? pw[i].toLowerCase()));
  for (let i = 0; i < pw.length;) {
    let j = i + 1, turns = 0, last = '';
    for (; j < pw.length; j++) {
      const a = keys[j - 1], b = keys[j];
      if (!a || !b) break;
      const dx = b.x - a.x, dy = b.y - a.y;
      if (!(Math.abs(dy) <= 1 && Math.abs(dx) <= 1 && (dx || dy))) break;
      const dir = `${Math.sign(dx)}${dy}`;
      if (dir !== last) { turns++; last = dir; }
    }
    if (j - i >= 4) { out.push({ from: i, to: j, kind: 'keyboard', guesses: 47 * (j - i) * 5 ** turns }); i = j; } else i++;
  }
  return out;
}

function dateMatches(pw: string, year: number): Match[] {
  const out: Match[] = [];
  const yearCost = (y: number) => Math.max(20, Math.abs(year - y));
  for (const m of pw.matchAll(/(?=((?:19|20)\d\d))/g)) out.push({ from: m.index!, to: m.index! + 4, kind: 'year', guesses: yearCost(+m[1]) });
  const ok = (d: number, m: number) => d >= 1 && d <= 31 && m >= 1 && m <= 12;
  const add = (from: number, len: number, a: number, b: number, y: number, sep: boolean) => {
    const full = y > 99 ? y : y + (y > year % 100 ? 1900 : 2000);
    if (full >= 1900 && full <= year + 20 && (ok(a, b) || ok(b, a))) out.push({ from, to: from + len, kind: 'date', guesses: 365 * yearCost(full) * (sep ? 4 : 1) });
  };
  for (let i = 0; i < pw.length; i++) {
    const s = pw.slice(i, i + 10);
    let m = /^(\d\d)(\d\d)((?:19|20)\d\d)/.exec(s); if (m) add(i, 8, +m[1], +m[2], +m[3], false);
    m = /^((?:19|20)\d\d)(\d\d)(\d\d)/.exec(s); if (m) add(i, 8, +m[2], +m[3], +m[1], false);
    m = /^(\d\d)(\d\d)(\d\d)/.exec(s); if (m) { add(i, 6, +m[1], +m[2], +m[3], false); add(i, 6, +m[2], +m[3], +m[1], false); }
    m = /^(\d{1,2})([-/._ ])(\d{1,2})\2((?:19|20)?\d\d)/.exec(s); if (m) add(i, m[0].length, +m[1], +m[3], +m[4], true);
    m = /^((?:19|20)\d\d)([-/._ ])(\d{1,2})\2(\d{1,2})/.exec(s); if (m) add(i, m[0].length, +m[3], +m[4], +m[1], true);
  }
  return out;
}

function repeatMatches(pw: string, inner: (s: string) => number): Match[] {
  const out: Match[] = [];
  for (let i = 0; i < pw.length;) {
    let best = { len: 0, unit: '' };
    for (let u = 1; u <= Math.min(40, (pw.length - i) / 2); u++) {
      const unit = pw.slice(i, i + u);
      let n = 1;
      while (pw.startsWith(unit, i + n * u)) n++;
      if (n > 1 && n * u >= 3 && n * u > best.len) best = { len: n * u, unit };
    }
    if (best.len) { out.push({ from: i, to: i + best.len, kind: 'repeat', guesses: Math.max(2, inner(best.unit)) * (best.len / best.unit.length) }); i += best.len; } else i++;
  }
  return out;
}

/** How many characters a blind attacker has to try per place. */
function alphabet(pw: string): number {
  return Math.max(10, (/\d/.test(pw) ? 10 : 0) + (/[a-z]/.test(pw) ? 26 : 0) + (/[A-Z]/.test(pw) ? 26 : 0) + (/[\x20-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(pw) ? 33 : 0) + (/[^\x20-\x7e]/.test(pw) ? 100 : 0));
}

const MAX = 1e300;
const cap = (n: number) => Math.min(n, MAX);

/** Cheapest way to cover the password: k parts cost their product times k!, plus 1000^(k-1) for guessing the structure. */
function cheapest(pw: string, matches: Match[], perChar: number): { guesses: number; parts: Match[] } {
  const n = pw.length;
  const maxParts = Math.min(n, 24);
  const at: Match[][] = Array.from({ length: n + 1 }, () => []);
  for (const m of matches) at[m.to].push(m);
  // best[k][j]: product for the first j characters in k parts.
  const best = Array.from({ length: maxParts + 1 }, () => new Array<number>(n + 1).fill(Infinity));
  const from: (Match | null)[][] = Array.from({ length: maxParts + 1 }, () => new Array<Match | null>(n + 1).fill(null));
  best[0][0] = 1;
  for (let k = 1; k <= maxParts; k++) for (let j = k; j <= n; j++) {
    for (const m of at[j]) {
      const g = cap(best[k - 1][m.from] * m.guesses);
      if (best[k - 1][m.from] < Infinity && g < best[k][j]) { best[k][j] = g; from[k][j] = m; }
    }
    for (let i = j - 1; i >= 0; i--) { // a run of characters that fit no pattern
      if (best[k - 1][i] === Infinity || from[k - 1][i]?.kind === 'random') continue;
      const g = cap(best[k - 1][i] * Math.max(perChar ** (j - i), 11));
      if (g < best[k][j]) { best[k][j] = g; from[k][j] = { from: i, to: j, kind: 'random', guesses: perChar ** (j - i) }; }
    }
  }
  let guesses = Infinity, pick = 1, fact = 1;
  for (let k = 1; k <= maxParts; k++) {
    fact *= k;
    const g = cap(best[k][n] * fact + 1000 ** (k - 1));
    if (best[k][n] < Infinity && g < guesses) { guesses = g; pick = k; }
  }
  const parts: Match[] = [];
  for (let k = pick, j = n; k > 0; k--) { const m = from[k][j]!; parts.unshift(m); j = m.from; }
  return { guesses, parts };
}

export interface AnalyseOptions {
  /** The current year, for judging dates. */
  year: number;
  /** Names, places and words connected to the person. */
  own?: string[];
}

export function analysePassword(password: string, { year, own = [] }: AnalyseOptions, nested = false): Analysis {
  if (!password) return { low: 0, high: 0, score: 0, parts: [] };
  const pw = password.slice(0, 200); // already far beyond "strong"
  const mine = new Set(own.map(w => w.trim().toLowerCase()).filter(w => w.length >= 3));
  const run = (perChar: number) => {
    const matches = [
      ...wordMatches(pw, mine), ...sequenceMatches(pw), ...keyboardMatches(pw), ...dateMatches(pw, year),
      ...(nested ? [] : repeatMatches(pw, unit => { const r = analysePassword(unit, { year, own }, true); return perChar > 10 ? r.high : r.low; })),
    ];
    return cheapest(pw, matches, perChar);
  };
  const low = run(10);
  const high = Math.max(low.guesses, run(alphabet(pw)).guesses);
  const parts = low.parts.map(m => ({ kind: m.kind, token: pw.slice(m.from, m.to) }));
  if (password.length > pw.length) parts.push({ kind: 'random', token: password.slice(pw.length) });
  const g = low.guesses;
  return { low: g, high, score: g < 1e6 ? 0 : g < 1e9 ? 1 : g < 1e12 ? 2 : g < 1e15 ? 3 : 4, parts };
}

export interface Attack { id: 'online' | 'slow' | 'fast'; perSecond: number }
/** Example speeds: a site that allows 100 tries an hour; a leak hashed slowly (bcrypt); a leak hashed fast (MD5) on one strong graphics card. */
export const ATTACKS: Attack[] = [
  { id: 'online', perSecond: 100 / 3600 },
  { id: 'slow', perSecond: 1e4 },
  { id: 'fast', perSecond: 1e11 },
];

export const crackSeconds = (guesses: number, a: Attack): number => guesses / a.perSecond;

export type DurationUnit = 'instant' | 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year' | 'forever';
export function duration(seconds: number): { unit: DurationUnit; n: number } {
  const steps: [DurationUnit, number][] = [['year', 31_557_600], ['month', 2_629_800], ['day', 86_400], ['hour', 3600], ['minute', 60], ['second', 1]];
  if (!(seconds < 31_557_600 * 1e6)) return { unit: 'forever', n: 0 };
  for (const [unit, size] of steps) if (seconds >= size) return { unit, n: Math.floor(seconds / size) };
  return { unit: 'instant', n: 0 };
}
