import { useCallback, useEffect, useRef, useState } from 'react';
import { Drum } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { decodeForBpm, detectBpm, tapBpm, tempoName } from '@/tools/media/bpm.lib';
import { AUDIO_ACCEPT, VIDEO_ACCEPT, useObjectUrl } from './media-job';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; fileTitle: string; drop: string; working: string; none: string; failed: string; confidence: string; high: string; medium: string; low: string; octave: string; half: string; dbl: string;
  another: string; tapTitle: string; tap: string; tapHelp: string; tapMore: string; taps: string; reset: string; listen: string;
}> = {
  en: {
    intro: 'Find the tempo of a song from its file, or tap along with music playing anywhere. Everything happens in your browser — nothing is uploaded.',
    fileTitle: 'From a file', drop: 'Drop a song, or click to choose', working: 'Listening for the beat…', none: 'No regular beat found. Try tapping along instead.', failed: 'This browser can’t read the sound of this file. Try MP3, M4A or WAV, or tap along instead.',
    confidence: 'Confidence', high: 'high', medium: 'medium', low: 'low', octave: 'Feels twice as fast or slow? Both can be right:', half: 'Half', dbl: 'Double', another: 'Choose another file',
    tapTitle: 'Tap tempo', tap: 'Tap here', tapHelp: 'Tap the button or press the space bar on every beat. It starts over after a 2-second pause.', tapMore: 'Keep tapping…', taps: 'Taps', reset: 'Start over', listen: 'Listen to the song',
  },
  id: {
    intro: 'Cari tempo lagu dari filenya, atau ketuk mengikuti musik yang sedang diputar di mana saja. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    fileTitle: 'Dari file', drop: 'Letakkan lagu, atau klik untuk memilih', working: 'Mencari ketukan…', none: 'Tidak ditemukan ketukan yang teratur. Coba ketuk mengikuti lagunya.', failed: 'Browser ini tidak bisa membaca suara file ini. Coba MP3, M4A, atau WAV, atau ketuk mengikuti lagunya.',
    confidence: 'Keyakinan', high: 'tinggi', medium: 'sedang', low: 'rendah', octave: 'Terasa dua kali lebih cepat atau lambat? Keduanya bisa benar:', half: 'Setengah', dbl: 'Dua kali', another: 'Pilih file lain',
    tapTitle: 'Ketuk tempo', tap: 'Ketuk di sini', tapHelp: 'Ketuk tombol atau tekan spasi di setiap ketukan. Hitungan mulai lagi setelah jeda 2 detik.', tapMore: 'Terus ketuk…', taps: 'Ketukan', reset: 'Mulai lagi', listen: 'Dengarkan lagunya',
  },
};
const PAUSE = 2000;
type State = { kind: 'working' | 'none' | 'failed' } | { kind: 'found'; bpm: number; confidence: number };

export default function BpmFinder({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<State>({ kind: 'working' });
  const [taps, setTaps] = useState<number[]>([]);
  const url = useObjectUrl(file);
  const num = (n: number) => n.toFixed(1).replace('.', lang === 'id' ? ',' : '.');

  useEffect(() => {
    if (!file) return;
    const ctrl = new AbortController();
    setState({ kind: 'working' });
    decodeForBpm(file, ctrl.signal).then(({ samples, rate }) => {
      if (ctrl.signal.aborted) return;
      const r = detectBpm(samples, rate);
      setState(r ? { kind: 'found', ...r } : { kind: 'none' });
    }).catch(() => { if (!ctrl.signal.aborted) setState({ kind: 'failed' }); });
    return () => ctrl.abort();
  }, [file]);

  const tap = useCallback((at: number) => setTaps(p => (p.length && at - p[p.length - 1] > PAUSE ? [at] : [...p.slice(-63), at])), []);
  const tapRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // The space bar works anywhere on the page, except where it already does something.
    const free = (e: KeyboardEvent) => e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey
      && (e.target === tapRef.current || !(e.target as HTMLElement | null)?.closest?.('input, textarea, select, button, a, audio, summary, [contenteditable], [role="button"], [role="dialog"]'));
    const down = (e: KeyboardEvent) => { if (!free(e)) return; e.preventDefault(); if (!e.repeat) tap(e.timeStamp); };
    const up = (e: KeyboardEvent) => { if (free(e)) e.preventDefault(); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [tap]);
  const tapped = tapBpm(taps);
  const box = 'border-2 border-border bg-muted p-3';
  const heading = 'text-sm font-bold uppercase tracking-wide';

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <section className="space-y-3">
        <h2 className={heading}>{t.fileTitle}</h2>
        {!file ? (
          <Dropzone multiple={false} accept={`${AUDIO_ACCEPT},${VIDEO_ACCEPT}`} onDrop={f => { if (f[0]) setFile(f[0]); }}><p className="text-sm font-bold">{t.drop}</p></Dropzone>
        ) : (
          <>
            <p className="truncate font-mono text-sm">{file.name}</p>
            <div aria-live="polite">
              {state.kind === 'working' && <p className="text-sm text-muted-foreground">{t.working}</p>}
              {state.kind === 'none' && <Alert variant="error">{t.none}</Alert>}
              {state.kind === 'failed' && <Alert variant="error">{t.failed}</Alert>}
              {state.kind === 'found' && (
                <div className={box}>
                  <p className="font-display text-5xl font-bold tabular-nums"><span data-testid="bpm">{num(state.bpm)}</span> <span className="text-xl">BPM</span></p>
                  <p className="text-sm">{tempoName(state.bpm)} · {t.confidence}: {state.confidence > 0.5 ? t.high : state.confidence > 0.25 ? t.medium : t.low}</p>
                  <p className="mt-2 text-sm text-muted-foreground">{t.octave} <span data-testid="octaves" className="text-foreground">{t.half} {num(state.bpm / 2)} · {t.dbl} {num(state.bpm * 2)}</span></p>
                </div>
              )}
            </div>
            {url && state.kind !== 'failed' && <audio src={url} controls aria-label={t.listen} className="w-full" />}
            <Button variant="ghost" onClick={() => setFile(null)}>{t.another}</Button>
          </>
        )}
      </section>
      <section className="space-y-3">
        <h2 className={heading}>{t.tapTitle}</h2>
        <button ref={tapRef} type="button" onPointerDown={e => { if (e.button === 0) tap(e.timeStamp); }} onClick={e => { if (e.detail === 0) tap(e.timeStamp); }}
          className="flex h-32 w-full touch-manipulation select-none flex-col items-center justify-center gap-2 border-2 border-border bg-accent font-bold uppercase tracking-wide text-accent-foreground shadow-brutal active:translate-x-[2px] active:translate-y-[2px] active:shadow-none">
          <Drum className="h-8 w-8" aria-hidden="true" />{t.tap}
        </button>
        <p className="text-xs text-muted-foreground">{t.tapHelp}</p>
        {taps.length > 0 && (
          <div className={`${box} flex flex-wrap items-center justify-between gap-2`}>
            <div>
              <p className="font-display text-4xl font-bold tabular-nums"><span data-testid="tap-bpm">{tapped ? num(tapped) : '–'}</span> <span className="text-lg">BPM</span></p>
              <p className="text-sm">{t.taps}: {taps.length}{tapped ? ` · ${tempoName(tapped)}` : ''}{taps.length < 8 ? ` · ${t.tapMore}` : ''}</p>
            </div>
            <Button variant="secondary" onClick={() => setTaps([])}>{t.reset}</Button>
          </div>
        )}
      </section>
    </div>
  );
}
