/**
 * Fraction arithmetic with the working written out: chains of + − × ÷, simplifying,
 * comparing, and decimals (also repeating ones) to fractions. Exact, on BigInt. Pure.
 */
import type { Lang } from '@/i18n/config';
import { absBig, add, cmp, div, gcdBig, isZero, lcmBig, mul, neg, parseRat, rat, ratText, sub, type Rat } from './rational.lib';

/** The three boxes of one fraction: whole number, top, bottom. */
export interface Field { whole: string; num: string; den: string }
export type FieldError = 'empty' | 'bad' | 'zero';
export type Op = '+' | '-' | '×' | '÷';
export interface Step { note: string; math: string }

export function readField(f: Field, lang: Lang): { value: Rat; error?: undefined } | { value: null; error: FieldError } {
  const [w, n, d] = [f.whole, f.num, f.den].map(x => x.trim().replace(/[−–]/g, '-'));
  if (!w && !n && !d) return { value: null, error: 'empty' };
  const no = (error: FieldError) => ({ value: null, error });
  if (!n && !d) {
    const v = parseRat(w, lang);
    return v ? { value: v } : no('bad');
  }
  const top = parseRat(n, lang), bottom = parseRat(d, lang);
  if (!top || !bottom) return no('bad');
  if (isZero(bottom)) return no('zero');
  const part = div(top, bottom);
  if (!w) return { value: part };
  const whole = parseRat(w, lang);
  if (!whole || whole.d !== 1n || part.n < 0n) return no('bad');
  return { value: w.startsWith('-') ? sub(whole, part) : add(whole, part) };
}

export function typedText(f: Field): string {
  const part = f.num.trim() || f.den.trim() ? `${f.num.trim()}/${f.den.trim()}` : '';
  return [f.whole.trim(), part].filter(Boolean).join(' ');
}

const T = {
  en: {
    same: 'The denominators are the same, so work with the numerators.',
    lcm: (d: string) => `Rewrite both with the common denominator ${d} (the LCM of the denominators).`,
    mul: 'Multiply the numerators and the denominators, then simplify.', div: 'Dividing is multiplying by the flipped second fraction.',
    gcd: 'Find the greatest common divisor (GCD) of the numerator and denominator.', by: (g: string) => `Divide both by ${g}.`, already: 'The GCD is 1, so this is already the simplest form.',
    places: 'Write the digits over 1 followed by one zero for each decimal place.', simplify: 'Simplify.', whole: 'A whole number has denominator 1.',
    x: 'Call the number x.', shift: 'Move the decimal mark to just before the repeating part.', period: 'Move it once more, past one full repeat.', minus: 'Subtract, and the repeating parts cancel.', solve: 'Solve for x and simplify.',
  },
  id: {
    same: 'Penyebutnya sudah sama, jadi cukup hitung pembilangnya.',
    lcm: (d: string) => `Samakan penyebutnya menjadi ${d} (KPK dari kedua penyebut).`,
    mul: 'Kalikan pembilang dengan pembilang dan penyebut dengan penyebut, lalu sederhanakan.', div: 'Membagi sama dengan mengalikan dengan kebalikan pecahan kedua.',
    gcd: 'Cari faktor persekutuan terbesar (FPB) dari pembilang dan penyebut.', by: (g: string) => `Bagi keduanya dengan ${g}.`, already: 'FPB-nya 1, jadi ini sudah bentuk paling sederhana.',
    places: 'Tulis angkanya di atas 1 yang diikuti satu nol untuk setiap angka di belakang koma.', simplify: 'Sederhanakan.', whole: 'Bilangan bulat punya penyebut 1.',
    x: 'Misalkan bilangannya x.', shift: 'Geser koma sampai tepat sebelum bagian berulang.', period: 'Geser lagi melewati satu kali pengulangan.', minus: 'Kurangkan, maka bagian berulangnya habis.', solve: 'Hitung x lalu sederhanakan.',
  },
};

const wrap = (s: string) => (s.startsWith('-') ? `(${s})` : s);

function oneStep(a: Rat, b: Rat, op: Op, lang: Lang): { value: Rat; step: Step } {
  const t = T[lang], left = ratText(a), right = wrap(ratText(b));
  const finish = (raw: string, v: Rat) => (raw === ratText(v) ? raw : `${raw} = ${ratText(v)}`);
  if (op === '×') {
    const value = mul(a, b);
    return { value, step: { note: t.mul, math: `${left} × ${right} = ${finish(`${a.n * b.n}/${a.d * b.d}`, value)}` } };
  }
  if (op === '÷') {
    const value = div(a, b), s = b.n < 0n ? -1n : 1n;
    return { value, step: { note: t.div, math: `${left} ÷ ${right} = ${left} × ${wrap(`${b.d * s}/${b.n * s}`)} = ${finish(`${a.n * b.d * s}/${a.d * b.n * s}`, value)}` } };
  }
  const value = op === '+' ? add(a, b) : sub(a, b), d = lcmBig(a.d, b.d), sign = op === '-' ? '−' : '+';
  const x = a.n * (d / a.d), y = b.n * (d / b.d), raw = `${op === '+' ? x + y : x - y}/${d}`;
  const same = a.d === b.d;
  const middle = same ? '' : `${x}/${d} ${sign} ${wrap(`${y}/${d}`)} = `;
  return { value, step: { note: same ? t.same : t.lcm(String(d)), math: `${left} ${sign} ${right} = ${middle}${d === 1n ? ratText(value) : finish(raw, value)}` } };
}

/** Work out a chain such as a + b × c, with × and ÷ first, one step per operation. */
export function calcChain(values: Rat[], ops: Op[], lang: Lang): { value: Rat | null; steps: Step[]; error?: 'zero' } {
  const v = [...values], o = ops.slice(0, values.length - 1), steps: Step[] = [];
  while (o.length) {
    let i = o.findIndex(x => x === '×' || x === '÷');
    if (i < 0) i = 0;
    if (o[i] === '÷' && isZero(v[i + 1])) return { value: null, steps: [], error: 'zero' };
    const r = oneStep(v[i], v[i + 1], o[i], lang);
    steps.push(r.step);
    v.splice(i, 2, r.value);
    o.splice(i, 1);
  }
  return { value: v[0] ?? null, steps };
}

export function simplifySteps(n: bigint, d: bigint, lang: Lang): { value: Rat; gcd: bigint; steps: Step[] } {
  const t = T[lang], value = rat(n, d), g = gcdBig(n, d), abs = [absBig(n), absBig(d)];
  const steps = [{ note: t.gcd, math: `${lang === 'id' ? 'FPB' : 'GCD'}(${abs[0]}, ${abs[1]}) = ${g}` }];
  steps.push(g === 1n && d > 0n ? { note: t.already, math: ratText(value) } : { note: t.by(String(g)), math: `${n}/${d} = ${ratText(value)}` });
  return { value, gcd: g, steps };
}

/** Order fractions from small to large, with every numerator over the common denominator. */
export function compareFractions(values: Rat[]) {
  const common = values.reduce((m, v) => lcmBig(m, v.d), 1n);
  const order = values.map((_, i) => i).sort((a, b) => cmp(values[a], values[b]) || a - b);
  return { common, order, numerators: values.map(v => v.n * (common / v.d)), signs: order.slice(1).map((k, i) => (cmp(values[order[i]], values[k]) ? '<' : '=')) };
}

/** A typed decimal to a fraction, with the school method for repeating decimals. */
export function decimalSteps(input: string, lang: Lang): { value: Rat; steps: Step[] } | null {
  const s = input.trim(), t = T[lang];
  if (/[/\s¼½¾⅓-⅞]/.test(s)) return null;
  const value = parseRat(s, lang);
  if (!value) return null;
  const minus = /^[-−–]/.test(s), abs = minus ? neg(value) : value, sg = minus ? '-' : '';
  const m = /[.,](\d*)(?:\((\d+)\))?$/.exec(s);
  if (value.d === 1n && !m?.[2]) return { value, steps: [{ note: t.whole, math: `${s} = ${value.n}/1` }] };
  const places = 10n ** BigInt(m![1].length), rep = m![2];
  if (!rep) {
    const top = abs.n * (places / abs.d), raw = `${sg}${top}/${places}`;
    return { value, steps: [{ note: t.places, math: `${s} = ${raw}` }, ...(raw === ratText(value) ? [] : [{ note: t.simplify, math: `${raw} = ${ratText(value)}` }])] };
  }
  const period = 10n ** BigInt(rep.length), big = places * period, mark = lang === 'id' ? ',' : '.';
  const low = (() => { const x = mul(abs, rat(places)); const f = rat(BigInt(rep), period - 1n); return sub(x, f).n; })();
  const high = low * period + BigInt(rep), k = big - places;
  const name = (p: bigint) => (p === 1n ? 'x' : `${p}x`);
  return {
    value,
    steps: [
      { note: t.x, math: `x = ${s}` },
      ...(places > 1n ? [{ note: t.shift, math: `${name(places)} = ${sg}${low}${mark}(${rep})` }] : []),
      { note: t.period, math: `${name(big)} = ${sg}${high}${mark}(${rep})` },
      { note: t.minus, math: `${name(big)} − ${name(places)} = ${minus ? `-${high} + ${low}` : `${high} − ${low}`} = ${sg}${high - low}` },
      { note: t.solve, math: `${name(k)} = ${sg}${high - low}` },
      { note: t.solve, math: `x = ${sg}${high - low}/${k}${`${sg}${high - low}/${k}` === ratText(value) ? '' : ` = ${ratText(value)}`}` },
    ],
  };
}
