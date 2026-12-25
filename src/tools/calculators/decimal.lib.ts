/**
 * Decimal numbers as people type them in English ("1,234.5") or Indonesian
 * ("1.234,5"). Shared by the seller calculators. Pure.
 */
import type { Lang } from '@/i18n/config';

/** Read a typed number, or null when there is nothing to read. Minus signs are ignored. */
export function parseDecimal(input: string, lang: Lang): number | null {
  const s = String(input ?? '').replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return null;
  const dots = s.split('.').length - 1, commas = s.split(',').length - 1;
  let mark = '';
  if (dots && commas) mark = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
  else if (dots + commas === 1) {
    const used = dots ? '.' : ',';
    // "1.500" is 1500 in Indonesian and 1.5 in English; "0.250" and "9.25" can only be decimals.
    const grouped = /^[1-9]\d{0,2}[.,]\d{3}$/.test(s) && used === (lang === 'id' ? '.' : ',');
    if (!grouped) mark = used;
  }
  const at = mark ? s.lastIndexOf(mark) : s.length;
  const n = Number(`${s.slice(0, at).replace(/\D/g, '') || '0'}.${s.slice(at).replace(/\D/g, '') || '0'}`);
  return Number.isFinite(n) ? n : null;
}

/** Write a number with the language's decimal mark and no thousands grouping. */
export function formatDecimal(n: number | null | undefined, lang: Lang): string {
  if (n == null || !Number.isFinite(n)) return '';
  const s = n.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 6 });
  return lang === 'id' ? s.replace('.', ',') : s;
}
