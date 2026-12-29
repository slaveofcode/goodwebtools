import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Languages } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { splitForTranslation, joinTranslation, guessLanguage, type Direction } from '@/tools/text/translate.lib';
import type { Lang } from '@/i18n/config';

const MAX_CHARS = 20_000;
const NAMES: Record<Lang, { en: string; id: string }> = { en: { en: 'English', id: 'Indonesian' }, id: { en: 'Inggris', id: 'Indonesia' } };

const TR: Record<Lang, {
  intro: string; source: string; result: string; placeholder: string; translate: string; swap: string; translating: string;
  download: string; firstUse: string; looksLike: (l: string) => string; switchTo: string; tooLong: (n: number) => string; failed: string; copy: string;
}> = {
  en: {
    intro: 'Translate between English and Indonesian on your device — the text never leaves your browser. The first time, the translation model (about 120 MB per direction) is downloaded once and saved by your browser.',
    source: 'Text', result: 'Translation', placeholder: 'Type or paste text to translate…', translate: 'Translate', swap: 'Swap languages',
    translating: 'Translating…', download: 'Downloading the translation model (first time only)…',
    firstUse: 'First use downloads about 120 MB for this direction; it’s then saved, so you download it only once.',
    looksLike: l => `This looks like ${l}.`, switchTo: 'Switch direction', tooLong: n => `Up to ${n.toLocaleString('en')} characters at a time.`,
    failed: 'Translation failed. Check your connection for the first download, then try again.', copy: 'Copy translation',
  },
  id: {
    intro: 'Terjemahkan antara bahasa Inggris dan Indonesia di perangkat Anda — teksnya tidak pernah keluar dari browser. Pertama kali, model terjemahan (sekitar 120 MB per arah) diunduh sekali dan disimpan oleh browser Anda.',
    source: 'Teks', result: 'Terjemahan', placeholder: 'Ketik atau tempel teks yang ingin diterjemahkan…', translate: 'Terjemahkan', swap: 'Tukar bahasa',
    translating: 'Menerjemahkan…', download: 'Mengunduh model terjemahan (hanya pertama kali)…',
    firstUse: 'Pemakaian pertama mengunduh sekitar 120 MB untuk arah ini; setelah itu disimpan, jadi cukup diunduh sekali.',
    looksLike: l => `Teks ini sepertinya bahasa ${l}.`, switchTo: 'Ganti arah', tooLong: n => `Maksimal ${n.toLocaleString('id')} karakter sekali terjemah.`,
    failed: 'Terjemahan gagal. Periksa koneksi untuk unduhan pertama, lalu coba lagi.', copy: 'Salin terjemahan',
  },
};

export default function Translator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const names = NAMES[lang] ?? NAMES.en;
  const [direction, setDirection] = useState<Direction>(lang === 'id' ? 'id-en' : 'en-id');
  const [text, setText] = useState('');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState<number | null>(null);
  const [error, setError] = useState('');
  const run = useRef(0);

  const [from, to] = direction.split('-') as ['en' | 'id', 'en' | 'id'];
  const guess = text.trim().length > 20 ? guessLanguage(text) : null;
  const mismatch = guess && guess !== from;

  useEffect(() => { setOut(''); }, [direction]);

  const translate = async () => {
    const pieces = splitForTranslation(text.slice(0, MAX_CHARS));
    if (!pieces.length) return;
    const id = ++run.current;
    setBusy(true); setError(''); setOut(''); setDownloading(null);
    try {
      const { translateInWorker } = await import('@/tools/text/translate.client');
      const texts = await translateInWorker(direction, pieces.map(p => p.text), {
        onProgress: r => { if (id === run.current) setDownloading(r); },
        onReady: () => { if (id === run.current) setDownloading(null); },
        onPartial: partial => { if (id === run.current) setOut(joinTranslation(pieces.slice(0, partial.length), partial)); },
      });
      if (id === run.current) setOut(joinTranslation(pieces, texts));
    } catch {
      if (id === run.current) setError(t.failed);
    } finally {
      if (id === run.current) { setBusy(false); setDownloading(null); }
    }
  };

  const swap = () => { setDirection(d => (d === 'en-id' ? 'id-en' : 'en-id')); if (out) { setText(out); setOut(''); } };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="flex flex-wrap items-center gap-2">
        <span data-testid="from-lang" className="min-w-24 text-center text-sm font-black uppercase tracking-wide">{names[from]}</span>
        <Button variant="secondary" onClick={swap} disabled={busy} aria-label={t.swap} title={t.swap}><ArrowLeftRight className="h-4 w-4" /></Button>
        <span data-testid="to-lang" className="min-w-24 text-center text-sm font-black uppercase tracking-wide">{names[to]}</span>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.source} — {names[from]}</span>
          <textarea value={text} onChange={e => setText(e.target.value)} placeholder={t.placeholder} rows={10} maxLength={MAX_CHARS}
            className="min-h-48 w-full border-2 border-border bg-background p-3 text-sm" />
          <span className="text-xs text-muted-foreground">{text.length.toLocaleString(lang)} / {MAX_CHARS.toLocaleString(lang)} · {t.tooLong(MAX_CHARS)}</span>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.result} — {names[to]}</span>
          <textarea value={out} readOnly rows={10} data-testid="translation" className="min-h-48 w-full border-2 border-border bg-muted p-3 text-sm" />
        </label>
      </div>
      {mismatch && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          {t.looksLike(names[guess!])}
          <Button variant="ghost" onClick={() => setDirection(guess === 'en' ? 'en-id' : 'id-en')}>{t.switchTo}</Button>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void translate()} disabled={busy || !text.trim()}><Languages className="h-4 w-4" />{busy ? t.translating : t.translate}</Button>
        <CopyButton value={out} label={t.copy} disabled={!out || busy} />
      </div>
      {downloading !== null && <ProgressBar percent={Math.round(downloading * 100)} label={t.download} />}
      {error && <Alert variant="error">{error}</Alert>}
      <p className="text-xs text-muted-foreground">{t.firstUse}</p>
    </div>
  );
}
