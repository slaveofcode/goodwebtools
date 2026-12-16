import { Wrench } from 'lucide-react';
import type { Lang } from '@/i18n/config';
import type { JsonFix } from '@/tools/dev/json-repair.lib';

const TR: Record<Lang, {
  fixed: string;
  lineBreaksEscaped: (n: number) => string;
  lineBreaksRemoved: (n: number) => string;
  controlChars: string;
  comments: string;
  trailingCommas: string;
  bom: string;
  joinInstead: string;
  keepInstead: string;
}> = {
  en: {
    fixed: 'Fixed automatically:',
    lineBreaksEscaped: n => `${n} line break${n === 1 ? '' : 's'} inside text kept as \\n`,
    lineBreaksRemoved: n => `${n} line break${n === 1 ? '' : 's'} inside text removed`,
    controlChars: 'tabs or control characters inside text escaped',
    comments: 'comments removed',
    trailingCommas: 'trailing commas removed',
    bom: 'byte-order mark removed',
    joinInstead: 'Remove the line breaks instead (text wrapped by a terminal or log)',
    keepInstead: 'Keep the line breaks as \\n instead',
  },
  id: {
    fixed: 'Diperbaiki otomatis:',
    lineBreaksEscaped: n => `${n} baris baru di dalam teks disimpan sebagai \\n`,
    lineBreaksRemoved: n => `${n} baris baru di dalam teks dihapus`,
    controlChars: 'tab atau karakter kontrol di dalam teks di-escape',
    comments: 'komentar dihapus',
    trailingCommas: 'koma di akhir dihapus',
    bom: 'byte-order mark dihapus',
    joinInstead: 'Hapus baris barunya saja (teks terpotong oleh terminal atau log)',
    keepInstead: 'Simpan baris barunya sebagai \\n saja',
  },
};

interface Props {
  lang?: Lang;
  fixes: JsonFix[];
  lineBreaks: number;
  /** Current choice for line breaks inside strings. */
  removeLineBreaks: boolean;
  onToggleLineBreaks?: (remove: boolean) => void;
}

/** Says what a lenient JSON parse repaired, and offers the other reading of line breaks. */
export function JsonRepairNote({ lang = 'en', fixes, lineBreaks, removeLineBreaks, onToggleLineBreaks }: Props) {
  if (fixes.length === 0) return null;
  const t = TR[lang] ?? TR.en;
  const parts = fixes.map(f => {
    switch (f) {
      case 'line-breaks': return removeLineBreaks ? t.lineBreaksRemoved(lineBreaks) : t.lineBreaksEscaped(lineBreaks);
      case 'control-chars': return t.controlChars;
      case 'comments': return t.comments;
      case 'trailing-commas': return t.trailingCommas;
      case 'bom': return t.bom;
    }
  });
  return (
    <div
      data-testid="json-repair-note"
      className="flex items-start gap-2 border-2 border-border bg-amber-100 p-3 text-sm font-medium text-black shadow-brutal-sm"
    >
      <Wrench className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="space-y-1 break-words">
        <p>{t.fixed} {parts.join('; ')}.</p>
        {fixes.includes('line-breaks') && onToggleLineBreaks && (
          <button type="button" className="underline" onClick={() => onToggleLineBreaks(!removeLineBreaks)}>
            {removeLineBreaks ? t.keepInstead : t.joinInstead}
          </button>
        )}
      </div>
    </div>
  );
}
