/**
 * Rupiah helpers shared by the money calculators: read what people type
 * ("10.000.000", "Rp 5.950.000", "1.250,5") and format whole rupiah. Pure.
 */

/** Parse an Indonesian-formatted amount: dots group thousands, a comma is the decimal mark. */
export function parseRupiah(input: string): number {
  const cleaned = String(input ?? '').replace(/[^\d,]/g, '');
  if (!cleaned) return 0;
  const [whole, frac = ''] = cleaned.split(',');
  const n = Number((whole || '0') + (frac ? '.' + frac.replace(/,/g, '') : ''));
  return Number.isFinite(n) ? n : 0;
}

/** Re-format a whole-rupiah input as the user types: digits only, dots every three. */
export function formatRupiahInput(input: string): string {
  const digits = String(input ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** "Rp1.234.567" (rounded to whole rupiah, minus sign before Rp). */
export function rupiah(value: number): string {
  const v = Math.round(Number.isFinite(value) ? value : 0);
  const s = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.abs(v));
  return (v < 0 ? '-Rp' : 'Rp') + s;
}
