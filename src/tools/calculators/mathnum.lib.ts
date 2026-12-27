import type { Lang } from '@/i18n/config';

/** A number for display: at most `digits` significant digits, the language's marks, never "NaN" or "-0". */
export function formatMath(n: number | null | undefined, lang: Lang, digits = 10): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  const r = Number(n.toPrecision(digits));
  if (r === 0) return '0';
  const abs = Math.abs(r);
  if (abs >= 1e15 || abs < 1e-6) {
    const [m, e] = r.toExponential().split('e');
    return `${lang === 'id' ? m.replace('.', ',') : m} × 10^${Number(e)}`;
  }
  return r.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: 12 });
}
