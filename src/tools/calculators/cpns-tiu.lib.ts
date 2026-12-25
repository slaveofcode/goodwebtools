/**
 * TIU question generators for the CPNS SKD simulator. Answers are computed, not typed,
 * and `check` carries the plain data so tests can work each answer out another way.
 */
import type { Question } from './cpns-types';

export type Rand = () => number;

export type Term = 'A' | 'B' | 'C';
export type Statement = ['all' | 'no' | 'some' | 'someNot', Term, Term];
/** 'P' is the sentence, '-P' its denial. */
export type Formula = ['is', string] | ['if', string, string] | ['or', string, string];

export type Check =
  | { kind: 'series'; rule: string }
  | { kind: 'sum' }
  | { kind: 'compare' }
  | { kind: 'story'; story: string; n: number[] }
  | { kind: 'order' }
  | { kind: 'terms'; premises: Statement[]; options: Statement[] }
  | { kind: 'logic'; premises: Formula[]; options: Formula[] }
  | { kind: 'analogy' }
  | { kind: 'figure'; rule: string };

export interface TiuQuestion extends Question {
  check: Check;
}

type Draft = Omit<TiuQuestion, 'id' | 'section' | 'scores' | 'topic'>;

const int = (r: Rand, min: number, max: number) => min + Math.floor(r() * (max - min + 1));
const pick = <T>(r: Rand, list: readonly T[]): T => list[Math.floor(r() * list.length)];
export const shuffled = <T>(r: Rand, list: readonly T[]): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const num = (n: number) => String(Math.round(n * 1000) / 1000).replace('.', ',').replace('-', '−');
const rupiah = (n: number) => `Rp${n.toString().replace(/\B(?=(\d{3})+$)/g, '.')}`;

/** The right number first, then four different wrong ones: likely slips, then near misses. */
function numberOptions(right: number, slips: number[], step = 1, fmt: (n: number) => string = num): string[] {
  const seen = [right];
  const near = [1, -1, 2, -2, 3, -3, 4, 5].map((k) => right + k * step);
  for (const n of [...slips, ...near]) {
    const ok = Number.isFinite(n) && (n > 0 || right <= 0) && !seen.some((s) => fmt(s) === fmt(n));
    if (ok && seen.length < 5) seen.push(n);
  }
  return seen.map(fmt);
}

/* ---------- number series ---------- */

function series(r: Rand): Draft {
  const rule = pick(r, ['tambah', 'kali', 'beda-naik', 'dua-larik', 'selang-seling', 'jumlah-dua'] as const);
  let t: number[] = [];
  let why = '';
  let shown = 5;
  if (rule === 'tambah') {
    const d = int(r, 3, 14) * pick(r, [1, 1, -1]);
    const a = d < 0 ? int(r, 80, 140) : int(r, 2, 40);
    t = Array.from({ length: 6 }, (_, i) => a + i * d);
    why = `Setiap suku ${d > 0 ? `ditambah ${d}` : `dikurangi ${-d}`}.`;
  } else if (rule === 'kali') {
    const q = pick(r, [2, 3]);
    const a = int(r, 2, 9);
    t = Array.from({ length: 6 }, (_, i) => a * q ** i);
    why = `Setiap suku dikalikan ${q}.`;
  } else if (rule === 'beda-naik') {
    const e = int(r, 1, 4);
    const d = int(r, 2, 7);
    t = [int(r, 2, 20)];
    for (let i = 0; i < 5; i++) t.push(t[i] + d + i * e);
    why = `Selisih antarsuku bertambah ${e} setiap kali: ${[0, 1, 2, 3, 4].map((i) => d + i * e).join(', ')}.`;
  } else if (rule === 'dua-larik') {
    shown = 6;
    const [a, d] = [int(r, 2, 15), int(r, 2, 6)];
    const [b, e] = [int(r, 40, 70), int(r, 2, 6)];
    t = Array.from({ length: 7 }, (_, i) => (i % 2 ? b - ((i - 1) / 2) * e : a + (i / 2) * d));
    why = `Ada dua larik yang berselang-seling. Suku ganjil bertambah ${d}, suku genap berkurang ${e}.`;
  } else if (rule === 'selang-seling') {
    const [a, k] = [int(r, 2, 9), int(r, 2, 6)];
    shown = 6;
    t = [a];
    for (let i = 0; i < 6; i++) t.push(i % 2 ? t[i] * 2 : t[i] + k);
    why = `Polanya bergantian: ditambah ${k}, lalu dikalikan 2.`;
  } else {
    shown = 6;
    t = [int(r, 1, 6), int(r, 3, 9)];
    for (let i = 0; i < 5; i++) t.push(t[i] + t[i + 1]);
    why = 'Setiap suku adalah jumlah dua suku sebelumnya.';
  }
  const right = t[shown];
  const last = t[shown - 1];
  return {
    text: `Perhatikan deret berikut.\n${t.slice(0, shown).map(num).join(', ')}, …\nBilangan berikutnya adalah ….`,
    options: numberOptions(right, [last + (last - t[shown - 2]), last + (t[1] - t[0]), right + 2, right - 2].filter((n) => n !== last), pick(r, [1, 2, 3])),
    explain: `${why} Bilangan berikutnya adalah ${num(right)}.`,
    check: { kind: 'series', rule },
  };
}

/* ---------- arithmetic ---------- */

function sum(r: Rand): Draft {
  const type = int(r, 0, 3);
  let expr: string;
  let right: number;
  let slips: number[];
  let why: string;
  if (type === 0) {
    const p = pick(r, [5, 10, 15, 20, 25, 30, 40, 60, 75]);
    const n = int(r, 4, 30) * 20;
    const c = int(r, 12, 90);
    const part = (p * n) / 100;
    [expr, right] = [`${p}% × ${n} + ${c}`, part + c];
    slips = [part, part - c, (p * (n + c)) / 100];
    why = `${p}% × ${n} = ${num(part)}, lalu ditambah ${c}.`;
  } else if (type === 1) {
    const [b, e] = shuffled(r, [3, 4, 5, 6, 8]);
    const [a, d] = [pick(r, [1, 2, 3, 5, 7].filter((k) => k < b && b % k > 0 || k === 1)), 1];
    const [n, m] = [b * int(r, 12, 24), e * int(r, 3, 6)];
    [expr, right] = [`${a}/${b} × ${n} − ${d}/${e} × ${m}`, (a * n) / b - m / e];
    slips = [(a * n) / b + m / e, (a * n) / b, n / b];
    why = `${a}/${b} × ${n} = ${(a * n) / b} dan ${d}/${e} × ${m} = ${m / e}.`;
  } else if (type === 2) {
    const [a, b, c, e] = [int(r, 15, 60), int(r, 6, 18), int(r, 3, 9), int(r, 2, 9)];
    const q = int(r, 3, 12);
    [expr, right] = [`${a} + ${b} × ${c} − ${e * q} : ${e}`, a + b * c - q];
    slips = [(a + b) * c - q, a + b * c + q, a + b * c];
    why = `Perkalian dan pembagian dikerjakan lebih dahulu: ${b} × ${c} = ${b * c} dan ${e * q} : ${e} = ${q}. Lalu ${a} + ${b * c} − ${q}.`;
  } else {
    const [a, b] = [int(r, 2, 9) * 4, int(r, 3, 9) * 5];
    const c = int(r, 11, 49) * 2;
    [expr, right] = [`0,25 × ${a} × ${b} + 0,5 × ${c}`, (a / 4) * b + c / 2];
    slips = [(a / 4) * b + c, (a / 4) * b, (a / 2) * b + c / 2];
    why = `0,25 × ${a} = ${a / 4}, dikalikan ${b} menjadi ${(a / 4) * b}. Lalu ditambah 0,5 × ${c} = ${c / 2}.`;
  }
  return { text: `Hasil dari ${expr} adalah ….`, options: numberOptions(right, slips, pick(r, [2, 5, 10])), explain: `${why} Hasilnya ${num(right)}.`, check: { kind: 'sum' } };
}

/* ---------- comparing two amounts ---------- */

export const COMPARE = ['x > y', 'x < y', 'x = y', 'x = −y', 'Hubungan x dan y tidak dapat ditentukan'];

function compare(r: Rand): Draft {
  const type = int(r, 0, 4);
  let lines: [string, string];
  let at: number;
  let why: string;
  if (type === 0) {
    const [p, n, q, m] = [int(r, 2, 9) * 5, int(r, 3, 12) * 20, int(r, 2, 9) * 5, int(r, 3, 12) * 20];
    lines = [`x = ${p}% × ${n}`, `y = ${q}% × ${m}`];
    const [x, y] = [(p * n) / 100, (q * m) / 100];
    at = x > y ? 0 : x < y ? 1 : 2;
    why = `x = ${num(x)} dan y = ${num(y)}.`;
  } else if (type === 1) {
    const [p, n] = shuffled(r, [15, 20, 25, 35, 40, 60, 80]);
    lines = [`x = ${p}% × ${n}`, `y = ${n}% × ${p}`];
    at = 2;
    why = `Keduanya sama dengan ${p} × ${n} : 100, yaitu ${num((p * n) / 100)}.`;
  } else if (type === 2) {
    const n = int(r, 3, 15);
    lines = [`x² = ${n * n}`, `y = ${n}`];
    at = 4;
    why = `x dapat bernilai ${n} atau −${n}. Bila x = ${n}, x sama dengan y. Bila x = −${n}, x lebih kecil daripada y.`;
  } else if (type === 3) {
    const a = int(r, 3, 30);
    const [b, c] = [a + int(r, 4, 9), a + int(r, 10, 14)];
    const swap = r() < 0.5;
    const [low, high] = [`${a} < # < ${b}`, `${b} < # < ${c}`];
    lines = [(swap ? high : low).replace('#', 'x'), (swap ? low : high).replace('#', 'y')];
    at = swap ? 0 : 1;
    why = `Semua nilai yang mungkin untuk ${swap ? 'y' : 'x'} kurang dari ${b}, sedangkan semua nilai ${swap ? 'x' : 'y'} lebih dari ${b}.`;
  } else {
    const a = int(r, 3, 30);
    const [b, c, d] = [a + 3, a + int(r, 8, 11), a + int(r, 13, 16)];
    lines = [`${a} < x < ${c}`, `${b} < y < ${d}`];
    at = 4;
    why = `Rentang nilainya beririsan. Misalnya x = ${b + 1} dan y = ${b + 2} memberi x < y, tetapi x = ${b + 2} dan y = ${b + 1} memberi x > y.`;
  }
  return {
    text: `Diketahui:\n${lines[0]}\n${lines[1]}\nHubungan yang tepat antara x dan y adalah ….`,
    options: [COMPARE[at], ...COMPARE.filter((_, i) => i !== at)],
    explain: `${why} Jadi, jawabannya: ${COMPARE[at]}.`,
    check: { kind: 'compare' },
  };
}

/* ---------- word problems ---------- */

const PEOPLE = ['Rina', 'Bayu', 'Sari', 'Dimas', 'Wulan', 'Yoga', 'Laras', 'Fajar', 'Tika', 'Galih'];

function story(r: Rand): Draft {
  const [who, other] = shuffled(r, PEOPLE);
  const type = pick(r, ['susul', 'bersama', 'pekerja', 'rata-rata', 'diskon', 'rasio', 'jarak', 'untung'] as const);
  let text: string;
  let right: number;
  let slips: number[];
  let why: string;
  let n: number[];
  let fmt: (v: number) => string = num;
  let step = 1;
  if (type === 'jarak') {
    const [v, h, w] = [int(r, 8, 18) * 5, int(r, 2, 4), int(r, 8, 18) * 5];
    n = [v, h, w];
    right = v * h + w * 2;
    text = `${who} berkendara selama ${h} jam dengan kecepatan ${v} km/jam, lalu 2 jam dengan kecepatan ${w} km/jam. Jarak yang ditempuhnya adalah … km.`;
    slips = [v * h + w, (v + w) * h, v * 2 + w * h];
    step = 10;
    why = `${v} × ${h} = ${v * h} km dan ${w} × 2 = ${w * 2} km. Jumlahnya ${right} km.`;
  } else if (type === 'susul') {
    const [v, gap] = [int(r, 6, 12) * 5, pick(r, [10, 15, 20])];
    const head = [1, 2].find((h) => (v * h) % gap === 0);
    if (!head) return story(r);
    n = [v, v + gap, head];
    right = (v * head) / gap;
    text = `${who} berangkat dari kota A dengan kecepatan ${v} km/jam. ${head} jam kemudian, ${other} menyusul dari tempat yang sama melalui jalan yang sama dengan kecepatan ${v + gap} km/jam. ${other} menyusul ${who} setelah berkendara selama … jam.`;
    slips = [right + head, right + 1, right + 2];
    why = `Saat ${other} berangkat, ${who} sudah menempuh ${v * head} km. Selisih kecepatannya ${gap} km/jam, jadi waktunya ${v * head} : ${gap} = ${right} jam.`;
  } else if (type === 'bersama') {
    const [a, b] = pick(r, [[3, 6], [4, 12], [6, 12], [10, 15], [12, 24], [20, 30], [15, 30], [12, 36], [6, 30]]);
    n = [a, b];
    right = (a * b) / (a + b);
    text = `${who} dapat menyelesaikan suatu pekerjaan dalam ${a} hari, sedangkan ${other} dalam ${b} hari. Jika bekerja bersama, mereka menyelesaikannya dalam … hari.`;
    slips = [(a + b) / 2, b - a, a - 1];
    why = `Dalam sehari mereka mengerjakan 1/${a} + 1/${b} = 1/${right} bagian, jadi butuh ${right} hari.`;
  } else if (type === 'pekerja') {
    const [w, k] = [int(r, 4, 12), pick(r, [2, 3, 4])];
    const d = k * int(r, 3, 7);
    const more = w * k;
    n = [w, d, more];
    right = d / k;
    text = `Sebuah pekerjaan selesai dalam ${d} hari oleh ${w} pekerja. Dengan kecepatan kerja yang sama, ${more} pekerja menyelesaikannya dalam … hari.`;
    slips = [d * k, d - k, d - 1];
    why = `Jumlah kerjanya ${w} × ${d} = ${w * d} hari-orang. Dibagi ${more} pekerja menjadi ${right} hari.`;
  } else if (type === 'rata-rata') {
    const [k, avg, up] = [int(r, 4, 9), int(r, 65, 80), int(r, 1, 2)];
    n = [k, avg, avg + up];
    right = avg + up * (k + 1);
    text = `Nilai rata-rata ${k} peserta adalah ${avg}. Setelah nilai ${who} dimasukkan, rata-ratanya menjadi ${avg + up}. Nilai ${who} adalah ….`;
    slips = [avg + up * k, avg + up, avg + k];
    why = `Jumlah nilai baru ${(k + 1) * (avg + up)} dikurangi jumlah nilai lama ${k * avg}, yaitu ${right}.`;
  } else if (type === 'diskon') {
    const [p, d, e] = [int(r, 4, 30) * 20000, pick(r, [10, 20, 25, 30, 40, 50]), pick(r, [10, 20])];
    n = [p, d, e];
    const once = (p * (100 - d)) / 100;
    right = (once * (100 - e)) / 100;
    text = `Harga sebuah tas ${rupiah(p)} mendapat diskon ${d}%, lalu diskon tambahan ${e}% dari harga setelah diskon pertama. Harga yang harus dibayar adalah ….`;
    slips = [(p * (100 - d - e)) / 100, once, (p * (100 - e)) / 100];
    fmt = rupiah;
    step = 5000;
    why = `Setelah diskon pertama harganya ${rupiah(once)}. Diskon tambahan ${e}% membuatnya menjadi ${rupiah(right)}.`;
  } else if (type === 'rasio') {
    const [a, b] = pick(r, [[2, 3], [3, 5], [4, 5], [3, 7], [5, 7], [2, 7]]);
    const k = int(r, 4, 15);
    n = [a, b, (b - a) * k];
    right = (a + b) * k;
    text = `Perbandingan buku ${who} dan ${other} adalah ${a} : ${b}. Jika selisih buku mereka ${n[2]}, jumlah buku keduanya adalah ….`;
    slips = [a * k, b * k, (a + b) * n[2]];
    why = `Selisih ${b - a} bagian sama dengan ${n[2]}, jadi satu bagian ${k}. Jumlahnya ${a + b} × ${k} = ${right}.`;
  } else {
    const [buy, p] = [int(r, 4, 40) * 10000, pick(r, [10, 15, 20, 25, 30, 40])];
    const sell = (buy * (100 + p)) / 100;
    n = [buy, sell];
    right = p;
    text = `Seorang pedagang membeli barang seharga ${rupiah(buy)} dan menjualnya seharga ${rupiah(sell)}. Keuntungannya adalah … dari harga beli.`;
    slips = [p + 5, p - 5, p + 10, p * 2];
    fmt = (v) => `${num(v)}%`;
    step = 5;
    why = `Keuntungannya ${rupiah(sell - buy)}. Dibagi harga beli ${rupiah(buy)}, hasilnya ${p}%.`;
  }
  return { text, options: numberOptions(right, slips, step, fmt), explain: why, check: { kind: 'story', story: type, n } };
}

/* ---------- ordering ---------- */

const ORDER = [
  { more: 'lebih tua', less: 'lebih muda', top: 'paling tua', low: 'paling muda' },
  { more: 'lebih tinggi', less: 'lebih pendek', top: 'paling tinggi', low: 'paling pendek' },
  { more: 'tiba lebih awal', less: 'tiba lebih akhir', top: 'tiba paling awal', low: 'tiba paling akhir' },
];

function order(r: Rand): Draft {
  const names = shuffled(r, PEOPLE).slice(0, 5);
  const w = pick(r, ORDER);
  const clues = shuffled(r, [0, 1, 2, 3].map((i) => (r() < 0.5
    ? `${names[i]} ${w.more} daripada ${names[i + 1]}.`
    : `${names[i + 1]} ${w.less} daripada ${names[i]}.`)));
  const at = pick(r, [0, 2, 4]);
  const ask = at === 0 ? `yang ${w.top}` : at === 4 ? `yang ${w.low}` : `yang berada tepat di tengah bila diurutkan dari yang ${w.top}`;
  return {
    text: `${clues.join(' ')}\nDi antara kelima orang itu, ${ask} adalah ….`,
    options: [names[at], ...names.filter((_, i) => i !== at)],
    explain: `Urutan dari yang ${w.top}: ${names.join(', ')}.`,
    check: { kind: 'order' },
  };
}

/* ---------- syllogisms ---------- */

const GROUPS = ['anggota klub baca', 'warga RT 05', 'penggemar catur', 'peserta lomba menulis', 'pemilik sepeda', 'relawan kebersihan', 'penabung di koperasi', 'pemain angklung', 'pengurus karang taruna'];
const say = ([q, a, b]: Statement, names: Record<Term, string>) => {
  const [s, p] = [names[a], names[b]];
  if (q === 'all') return `Semua ${s} adalah ${p}.`;
  if (q === 'no') return `Tidak ada ${s} yang merupakan ${p}.`;
  if (q === 'some') return `Sebagian ${s} adalah ${p}.`;
  return `Sebagian ${s} bukan ${p}.`;
};

/** Premises, the conclusion that follows, and four that do not. */
const TERM_FORMS: { premises: Statement[]; options: Statement[]; why: string }[] = [
  { premises: [['all', 'A', 'B'], ['all', 'B', 'C']], options: [['all', 'A', 'C'], ['all', 'C', 'A'], ['no', 'A', 'C'], ['someNot', 'A', 'C'], ['all', 'B', 'A']], why: 'Kelompok pertama berada di dalam kelompok kedua, dan kelompok kedua berada di dalam kelompok ketiga.' },
  { premises: [['all', 'A', 'B'], ['no', 'B', 'C']], options: [['no', 'A', 'C'], ['all', 'A', 'C'], ['some', 'A', 'C'], ['all', 'B', 'A'], ['some', 'C', 'B']], why: 'Karena kelompok kedua terpisah dari kelompok ketiga, semua yang ada di dalam kelompok kedua juga terpisah darinya.' },
  { premises: [['all', 'A', 'B'], ['some', 'A', 'C']], options: [['some', 'B', 'C'], ['all', 'B', 'C'], ['no', 'B', 'C'], ['all', 'C', 'A'], ['all', 'C', 'B']], why: 'Anggota kelompok pertama yang termasuk kelompok ketiga pasti juga termasuk kelompok kedua.' },
  { premises: [['some', 'A', 'B'], ['all', 'B', 'C']], options: [['some', 'A', 'C'], ['no', 'A', 'C'], ['all', 'C', 'B'], ['all', 'A', 'C'], ['all', 'C', 'A']], why: 'Anggota kelompok pertama yang termasuk kelompok kedua pasti juga termasuk kelompok ketiga.' },
  { premises: [['some', 'A', 'B'], ['no', 'B', 'C']], options: [['someNot', 'A', 'C'], ['no', 'A', 'C'], ['all', 'A', 'C'], ['some', 'B', 'C'], ['all', 'C', 'A']], why: 'Anggota kelompok pertama yang termasuk kelompok kedua pasti tidak termasuk kelompok ketiga.' },
];

const FACTS: [yes: string, no: string][] = [
  ['hujan turun', 'hujan tidak turun'], ['pertandingan ditunda', 'pertandingan tidak ditunda'], ['lampu ruang rapat menyala', 'lampu ruang rapat tidak menyala'],
  ['Rina datang', 'Rina tidak datang'], ['rapat dimulai', 'rapat tidak dimulai'], ['jalan utama ditutup', 'jalan utama tidak ditutup'],
  ['bus terlambat', 'bus tidak terlambat'], ['Bayu membawa bekal', 'Bayu tidak membawa bekal'], ['kantin buka', 'kantin tidak buka'],
];

const LOGIC_FORMS: { premises: Formula[]; options: Formula[]; why: string }[] = [
  { premises: [['if', 'P', 'Q'], ['is', '-Q']], options: [['is', '-P'], ['is', 'P'], ['is', 'Q'], ['if', '-P', 'Q'], ['if', '-Q', 'P']], why: 'Bila akibatnya tidak terjadi, sebabnya pasti tidak terjadi (modus tollens).' },
  { premises: [['if', 'P', 'Q'], ['if', 'Q', 'R']], options: [['if', 'P', 'R'], ['if', 'R', 'P'], ['if', '-P', '-R'], ['if', 'Q', 'P'], ['if', 'P', '-R']], why: 'Akibat pada pernyataan pertama menjadi sebab pada pernyataan kedua, sehingga keduanya dapat dirangkai.' },
  { premises: [['or', 'P', 'Q'], ['is', '-P']], options: [['is', 'Q'], ['is', '-Q'], ['is', 'P'], ['if', 'Q', 'P'], ['if', '-P', '-Q']], why: 'Sedikitnya satu dari dua hal itu terjadi. Karena yang pertama tidak terjadi, yang kedua pasti terjadi.' },
  { premises: [['if', 'P', 'Q'], ['if', 'Q', 'R'], ['is', 'P']], options: [['is', 'R'], ['is', '-R'], ['is', '-Q'], ['if', 'R', '-P'], ['if', 'Q', '-R']], why: 'Sebabnya terjadi, sehingga akibat pertama terjadi, dan karena itu akibat kedua juga terjadi.' },
];

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function syllogism(r: Rand): Draft {
  if (r() < 0.55) {
    const form = pick(r, TERM_FORMS);
    const [A, B, C] = shuffled(r, GROUPS);
    const names = { A, B, C };
    return {
      text: `${form.premises.map((s) => say(s, names)).join('\n')}\nKesimpulan yang pasti benar adalah ….`,
      options: form.options.map((s) => say(s, names)),
      explain: `${form.why} Kesimpulan lain mungkin saja benar, tetapi tidak pasti benar atau justru pasti salah. Dalam soal logika, “sebagian” berarti sedikitnya satu.`,
      check: { kind: 'terms', premises: form.premises, options: form.options },
    };
  }
  const form = pick(r, LOGIC_FORMS);
  const facts = shuffled(r, FACTS);
  const lit = (l: string) => facts['PQR'.indexOf(l.at(-1)!)][l.startsWith('-') ? 1 : 0];
  const tell = (f: Formula) => {
    if (f[0] === 'is') return `${cap(lit(f[1]))}.`;
    if (f[0] === 'if') return `Jika ${lit(f[1])}, maka ${lit(f[2])}.`;
    return `${cap(lit(f[1]))} atau ${lit(f[2])}.`;
  };
  return {
    text: `${form.premises.map(tell).join('\n')}\nKesimpulan yang pasti benar adalah ….`,
    options: form.options.map(tell),
    explain: form.why,
    check: { kind: 'logic', premises: form.premises, options: form.options },
  };
}

/* ---------- analogies ---------- */

export const ANALOGIES: Record<string, { how: string; flip: boolean; pairs: [string, string][] }> = {
  tempat: { how: 'Kata pertama adalah profesi dan kata kedua adalah tempat bekerjanya.', flip: true, pairs: [['guru', 'sekolah'], ['hakim', 'pengadilan'], ['koki', 'dapur'], ['pustakawan', 'perpustakaan'], ['petani', 'sawah'], ['peneliti', 'laboratorium']] },
  suara: { how: 'Kata pertama adalah hewan dan kata kedua adalah cara hewan itu bersuara.', flip: true, pairs: [['kuda', 'meringkik'], ['kucing', 'mengeong'], ['ayam jantan', 'berkokok'], ['anjing', 'menggonggong'], ['kambing', 'mengembik'], ['harimau', 'mengaum']] },
  lawan: { how: 'Kedua kata berlawanan arti.', flip: false, pairs: [['tinggi', 'rendah'], ['cepat', 'lambat'], ['panas', 'dingin'], ['terang', 'gelap'], ['kaya', 'miskin'], ['datang', 'pergi']] },
  sama: { how: 'Kedua kata memiliki arti yang sama atau hampir sama.', flip: false, pairs: [['cermat', 'teliti'], ['pandai', 'pintar'], ['gembira', 'senang'], ['sulit', 'sukar'], ['hampa', 'kosong'], ['lekas', 'segera']] },
  bagian: { how: 'Kata pertama adalah bagian dari kata kedua.', flip: true, pairs: [['roda', 'mobil'], ['jari', 'tangan'], ['dahan', 'pohon'], ['atap', 'rumah'], ['senar', 'gitar'], ['halaman', 'buku']] },
  bahan: { how: 'Kata pertama adalah bahan untuk membuat kata kedua.', flip: true, pairs: [['tepung', 'roti'], ['tanah liat', 'gerabah'], ['benang', 'kain'], ['kedelai', 'tempe'], ['tebu', 'gula'], ['susu', 'keju']] },
  ukur: { how: 'Kata pertama dipakai untuk mengukur kata kedua.', flip: true, pairs: [['termometer', 'suhu'], ['timbangan', 'berat'], ['jam', 'waktu'], ['mistar', 'panjang'], ['barometer', 'tekanan udara'], ['anemometer', 'kecepatan angin']] },
  perkakas: { how: 'Kata pertama adalah perkakas yang dipakai oleh kata kedua untuk bekerja.', flip: true, pairs: [['gergaji', 'tukang kayu'], ['kuas', 'pelukis'], ['stetoskop', 'dokter'], ['jarum', 'penjahit'], ['jala', 'nelayan'], ['gunting', 'penata rambut']] },
  ibuKota: { how: 'Kata pertama adalah negara dan kata kedua adalah ibu kotanya.', flip: true, pairs: [['Jepang', 'Tokyo'], ['Thailand', 'Bangkok'], ['Mesir', 'Kairo'], ['Prancis', 'Paris'], ['Italia', 'Roma'], ['Filipina', 'Manila']] },
};

/** Relations that could be argued to be the same, never offered against each other. */
export const TOO_CLOSE: [string, string][] = [['bagian', 'bahan'], ['bagian', 'ibuKota']];

function analogy(r: Rand): Draft {
  const key = pick(r, Object.keys(ANALOGIES));
  const group = ANALOGIES[key];
  const [stem, right, third] = shuffled(r, group.pairs);
  const others = shuffled(r, Object.keys(ANALOGIES).filter((k) => k !== key && !TOO_CLOSE.some((c) => c.includes(k) && c.includes(key))));
  const wrong = others.slice(0, 4).map((k) => pick(r, ANALOGIES[k].pairs));
  if (group.flip && r() < 0.6) wrong[0] = [third[1], third[0]];
  const show = ([a, b]: [string, string]) => `${a} : ${b}`;
  return {
    text: `${stem[0].toUpperCase()} : ${stem[1].toUpperCase()}\nPasangan kata yang hubungannya paling mirip adalah ….`,
    options: [right, ...wrong].map(show),
    explain: group.flip ? `${group.how} Urutan katanya juga harus sama.` : group.how,
    check: { kind: 'analogy' },
  };
}

/* ---------- figures ---------- */

/** shape/turn/fill/dots/mirror, for example arrow/90/solid/2/0 */
export interface Figure { shape: 'arrow' | 'flag' | 'poly3' | 'poly4' | 'poly5' | 'poly6' | 'poly7' | 'poly8'; turn: number; solid: boolean; dots: number; mirror: boolean }
export const code = (f: Partial<Figure> & Pick<Figure, 'shape'>) => `${f.shape}/${(((f.turn ?? 0) % 360) + 360) % 360}/${f.solid ? 'solid' : 'open'}/${f.dots ?? 0}/${f.mirror ? 1 : 0}`;
export function parseFigure(s: string): Figure {
  const [shape, turn, fill, dots, mirror] = s.split('/');
  return { shape: shape as Figure['shape'], turn: Number(turn), solid: fill === 'solid', dots: Number(dots), mirror: mirror === '1' };
}

/** Right figure first, then four other figures from the candidates. */
const figureOptions = (r: Rand, right: string, candidates: string[]) => [right, ...shuffled(r, [...new Set(candidates)].filter((c) => c !== right)).slice(0, 4)];
const ALL_TURNS = [0, 45, 90, 135, 180, 225, 270, 315];

function figure(r: Rand): Draft {
  const rule = pick(r, ['putar', 'putar-warna', 'sisi-titik', 'analogi', 'beda-sendiri'] as const);
  const next = 'Gambar yang tepat untuk melanjutkan pola tersebut adalah ….';
  if (rule === 'putar' || rule === 'putar-warna') {
    const shape = pick(r, ['arrow', 'flag'] as const);
    const step = pick(r, [45, 90, 135, -45, -90]);
    const start = pick(r, ALL_TURNS);
    const paint = rule === 'putar-warna';
    const first = r() < 0.5;
    const at = (i: number) => code({ shape, turn: start + i * step, solid: paint ? (i % 2 === 0) === first : first });
    const right = at(4);
    const f = parseFigure(right);
    const near = ALL_TURNS.map((turn) => code({ ...f, turn }));
    const swapped = [code({ ...f, solid: !f.solid }), code({ ...f, solid: !f.solid, turn: f.turn + step })];
    const options = paint ? [right, ...swapped, ...shuffled(r, near.filter((c) => c !== right)).slice(0, 2)] : figureOptions(r, right, near);
    return {
      text: `Perhatikan pola gambar berikut.\n${next}`,
      figures: [0, 1, 2, 3].map(at).concat('?'),
      options,
      explain: `Gambar diputar ${Math.abs(step)} derajat ${step > 0 ? 'searah' : 'berlawanan arah'} jarum jam setiap langkah${paint ? ', dan isinya bergantian antara penuh dan kosong' : ''}.`,
      check: { kind: 'figure', rule },
    };
  }
  if (rule === 'sisi-titik') {
    const up = r() < 0.5;
    const d0 = up ? 1 : 5;
    const at = (i: number) => code({ shape: `poly${3 + i}` as Figure['shape'], dots: up ? d0 + i : d0 - i });
    const right = at(4);
    const f = parseFigure(right);
    return {
      text: `Perhatikan pola gambar berikut.\n${next}`,
      figures: [0, 1, 2, 3].map(at).concat('?'),
      options: [right, code({ ...f, dots: f.dots + 1 }), code({ ...f, shape: 'poly6' }), code({ ...f, shape: 'poly8' }), code({ ...f, shape: 'poly8', dots: f.dots + 1 })],
      explain: `Jumlah sisi bertambah satu dan jumlah titik ${up ? 'bertambah' : 'berkurang'} satu setiap langkah, sehingga berikutnya segi-7 dengan ${f.dots} titik.`,
      check: { kind: 'figure', rule },
    };
  }
  if (rule === 'analogi') {
    const [s1, s2] = shuffled(r, ['arrow', 'flag'] as const);
    const turn = pick(r, [90, 180, 270]);
    const [paint, dot] = [r() < 0.5, int(r, 1, 2)];
    const [t1, t2] = [pick(r, ALL_TURNS), pick(r, ALL_TURNS)];
    const change = (f: Figure): Figure => ({ ...f, turn: (f.turn + turn) % 360, solid: paint ? !f.solid : f.solid, dots: f.dots + dot });
    const a = parseFigure(code({ shape: s1, turn: t1 }));
    const c = parseFigure(code({ shape: s2, turn: t2, dots: 1 }));
    const d = change(c);
    return {
      text: 'Gambar pertama berubah menjadi gambar kedua. Dengan perubahan yang sama, gambar ketiga menjadi ….',
      figures: [code(a), code(change(a)), code(c), '?'],
      options: [code(d), code({ ...d, turn: d.turn + 90 }), code({ ...d, turn: d.turn + 180, solid: !d.solid }), code({ ...d, solid: !d.solid }), code({ ...d, dots: d.dots === 2 ? 3 : 2 })],
      explain: `Gambar diputar ${turn === 270 ? '90 derajat berlawanan arah' : `${turn} derajat searah`} jarum jam${paint ? ', isinya dibalik (penuh menjadi kosong atau sebaliknya),' : ''} dan ditambah ${dot} titik.`,
      check: { kind: 'figure', rule },
    };
  }
  const mirror = r() < 0.5;
  const solid = r() < 0.5;
  const turns = shuffled(r, ALL_TURNS).slice(0, 5);
  return {
    text: 'Empat gambar berikut adalah gambar yang sama yang hanya diputar. Gambar yang berbeda sendiri adalah ….',
    options: turns.map((turn, i) => code({ shape: 'flag', turn, solid, mirror: i === 0 ? !mirror : mirror })),
    explain: 'Gambar yang benar adalah hasil pencerminan, sehingga tidak dapat diperoleh dengan memutar gambar lainnya.',
    check: { kind: 'figure', rule },
  };
}

/* ---------- the section ---------- */

export const TIU_TOPICS = {
  analogi: { name: 'Analogi', make: analogy, count: 5, few: 1 },
  silogisme: { name: 'Silogisme', make: syllogism, count: 4, few: 1 },
  analitis: { name: 'Penalaran analitis', make: order, count: 4, few: 1 },
  berhitung: { name: 'Berhitung', make: sum, count: 4, few: 1 },
  deret: { name: 'Deret angka', make: series, count: 4, few: 1 },
  perbandingan: { name: 'Perbandingan kuantitatif', make: compare, count: 3, few: 1 },
  cerita: { name: 'Soal cerita', make: story, count: 6, few: 2 },
  figural: { name: 'Figural', make: figure, count: 5, few: 2 },
} as const;

/** What makes two questions of a topic feel alike. */
function kindOf({ check: c, text, explain }: Draft): string {
  if (c.kind === 'series' || c.kind === 'figure') return c.rule;
  if (c.kind === 'story') return c.story;
  if (c.kind === 'terms' || c.kind === 'logic') return JSON.stringify(c.premises);
  if (c.kind === 'analogy') return explain;
  if (c.kind === 'compare') return text.replace(/\d+/g, '');
  return c.kind === 'sum' ? text.replace(/[\d,]+/g, '') : text;
}

/** Thirty-five questions, or ten for a short practice, grouped by topic. The right option is first. */
export function makeTiu(r: Rand, short = false): TiuQuestion[] {
  const out: TiuQuestion[] = [];
  const seen = new Set<string>();
  for (const [key, topic] of Object.entries(TIU_TOPICS)) {
    let made = 0;
    const want = short ? topic.few : topic.count;
    const kinds = new Set<string>();
    for (let tries = 0; made < want; tries++) {
      const q = topic.make(r);
      // One question of each kind, as long as the topic has kinds left.
      if (kinds.has(kindOf(q)) && tries < 200) continue;
      const mark = key === 'figural' ? (q.figures ?? q.options).join() : q.text;
      if (seen.has(mark)) continue;
      seen.add(mark);
      kinds.add(kindOf(q));
      made++;
      out.push({ ...q, id: `tiu-${key}-${made}`, section: 'tiu', topic: topic.name, scores: [5, 0, 0, 0, 0] });
    }
  }
  return out;
}
