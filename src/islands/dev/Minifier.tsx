import { useState } from 'react';
import { TextArea } from '@/components/ui/TextArea';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { useLivePreview } from '@/hooks/useLivePreview';
import { minifyHtml, minifyCss, minifyJs, type MinifyLang } from '@/tools/dev/minify.lib';
import type { Lang } from '@/i18n/config';

const LANGS: { key: MinifyLang; label: string; ext: string; mime: string }[] = [
  { key: 'html', label: 'HTML', ext: 'html', mime: 'text/html' },
  { key: 'css', label: 'CSS', ext: 'css', mime: 'text/css' },
  { key: 'js', label: 'JavaScript', ext: 'js', mime: 'text/javascript' },
];

const TR: Record<Lang, {
  intro: string;
  input: string;
  working: string;
  output: string;
  saved: (pct: number, from: number, to: number) => string;
}> = {
  en: {
    intro: 'Minify HTML, CSS or JavaScript to shrink file size — runs entirely in your browser, nothing is uploaded.',
    input: 'Source',
    working: 'Minifying…',
    output: 'Minified',
    saved: (pct, from, to) => `${from} → ${to} bytes · saved ${pct}%`,
  },
  id: {
    intro: 'Minify HTML, CSS, atau JavaScript untuk memperkecil ukuran berkas — berjalan sepenuhnya di browser Anda, tidak ada yang diunggah.',
    input: 'Sumber',
    working: 'Memproses…',
    output: 'Hasil minify',
    saved: (pct, from, to) => `${from} → ${to} bytes · hemat ${pct}%`,
  },
};

export default function Minifier({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [kind, setKind] = useState<MinifyLang>('css');
  const [input, setInput] = useState('');

  const active = LANGS.find(l => l.key === kind)!;

  const live = useLivePreview(
    input.trim()
      ? async () => (kind === 'html' ? minifyHtml(input) : kind === 'css' ? await minifyCss(input) : await minifyJs(input))
      : null,
    [input, kind],
    { delay: 300 },
  );
  const { busy, error } = live;
  const output = error ? '' : live.result ?? '';

  const fromBytes = new Blob([input]).size;
  const toBytes = new Blob([output]).size;
  const pct = fromBytes > 0 && output ? Math.round((1 - toBytes / fromBytes) * 100) : 0;

  const segClass = (a: boolean) =>
    `border-2 px-3 py-1 text-sm font-medium transition-all ${a ? 'border-border bg-accent text-accent-foreground shadow-brutal' : 'border-border hover:shadow-brutal'}`;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div className="flex flex-wrap gap-1">
        {LANGS.map(l => (
          <button key={l.key} onClick={() => setKind(l.key)}
            aria-pressed={kind === l.key} className={segClass(kind === l.key)}>{l.label}</button>
        ))}
      </div>

      <div className="space-y-1">
        <span className="block text-sm font-semibold">{t.input}</span>
        <TextArea value={input} onChange={e => setInput(e.target.value)} rows={8} spellCheck={false} />
      </div>

      {busy && !output && <p className="text-sm text-muted-foreground">{t.working}</p>}

      {error && <Alert variant="error">{error}</Alert>}

      {output && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">{t.output}</span>
            <span className="text-sm font-bold text-green-600 dark:text-green-400">{t.saved(pct, fromBytes, toBytes)}</span>
            <div className="flex gap-2">
              <DownloadTextButton text={output} filename={`minified.${active.ext}`} mime={active.mime} />
              <CopyButton value={output} />
            </div>
          </div>
          <TextArea value={output} readOnly rows={8} spellCheck={false} aria-label={t.output} data-testid="minify-output" />
        </div>
      )}
    </div>
  );
}
