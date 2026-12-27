import { parseCsv } from '@/tools/dev/csv.lib';

/** Read cells copied from a spreadsheet (tabs) or CSV text with commas, semicolons or pipes. */
export function parseTable(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const first = src.split(/\r?\n/).find(l => l.trim()) ?? '';
  const count = (d: string) => first.split(d).length - 1;
  const delimiter = ['\t', ';', ',', '|'].reduce((best, d) => (count(d) > count(best) ? d : best), '\t');
  const quoted = new RegExp(`(^|[\\n\\r${delimiter === '|' ? '\\|' : delimiter}])"`).test(src);
  const rows = quoted ? parseCsv(src, delimiter) : src.split(/\r\n|\r|\n/).map(l => l.split(delimiter));
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}
