import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { useStored } from '@/hooks/useStored';
import { clickSummary, level, type ClickSummary } from '@/tools/testers/click-speed.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    length: 'Length of the test', s: (n: number) => `${n} s`, input: 'Test', click: 'Click or tap', space: 'Spacebar', startClick: 'Click here to start', startSpace: 'Press the spacebar to start', go: 'Keep going!', wait: 'Time is up', left: 'seconds left',
    result: 'Your result', cps: 'clicks per second', hits: (n: number) => `${n} ${n === 1 ? 'click' : 'clicks'}`, peak: 'Best second', gap: 'Usual gap', record: 'New personal best!', best: 'Personal best', none: 'none yet', forget: 'Forget my records', again: 'Try again', each: 'Clicks in each second', second: 'Second',
    levels: ['Relaxed', 'Usual', 'Fast', 'Very fast', 'Beyond normal clicking (butterfly or drag clicking, or an auto clicker)'],
    note: 'The clock starts with your first click, which counts. The levels are a rough guide, not an official scale. Stop when your hand or wrist hurts.',
  },
  id: {
    length: 'Lama tes', s: (n: number) => `${n} dtk`, input: 'Tes', click: 'Klik atau ketuk', space: 'Spasi', startClick: 'Klik di sini untuk mulai', startSpace: 'Tekan spasi untuk mulai', go: 'Terus!', wait: 'Waktu habis', left: 'detik tersisa',
    result: 'Hasil Anda', cps: 'klik per detik', hits: (n: number) => `${n} klik`, peak: 'Detik terbaik', gap: 'Jeda biasa', record: 'Rekor pribadi baru!', best: 'Rekor pribadi', none: 'belum ada', forget: 'Hapus rekor saya', again: 'Coba lagi', each: 'Klik di setiap detik', second: 'Detik',
    levels: ['Santai', 'Biasa', 'Cepat', 'Sangat cepat', 'Di luar klik biasa (butterfly atau drag clicking, atau auto clicker)'],
    note: 'Waktu mulai berjalan sejak klik pertama, dan klik itu ikut dihitung. Tingkatannya hanya patokan kasar, bukan skala resmi. Berhentilah jika tangan atau pergelangan Anda sakit.',
  },
};

const LENGTHS = [1, 5, 10, 60];
type Mode = 'click' | 'space';
const isRecords = (v: unknown): v is Record<string, number> => !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(n => typeof n === 'number');
/** Clicks right after the end belong to the last test, not to a new one. */
const PAUSE = 1200;

export default function CpsTest({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [seconds, setSeconds] = useState(5);
  const [mode, setMode] = useState<Mode>('click');
  const [state, setState] = useState<'idle' | 'running' | 'pause' | 'done'>('idle');
  const [count, setCount] = useState(0);
  const [left, setLeft] = useState(5);
  const [result, setResult] = useState<(ClickSummary & { record: boolean }) | null>(null);
  const [records, setRecords] = useStored<Record<string, number>>('gwt:cps-records', {}, isRecords);
  const run = useRef({ start: 0, times: [] as number[], state: 'idle' as typeof state });
  const key = `${mode}-${seconds}`;
  const best = records[key];

  const to = useCallback((s: 'idle' | 'running' | 'pause' | 'done') => { run.current.state = s; setState(s); }, []);
  const reset = useCallback(() => { run.current.times = []; run.current.state = 'idle'; setState('idle'); setCount(0); setResult(null); }, []);
  useEffect(() => { reset(); setLeft(seconds); }, [seconds, mode, reset]);

  const hit = useCallback((at: number) => {
    const r = run.current;
    if (r.state === 'pause') return;
    if (r.state !== 'running') { r.start = at; r.times = []; setResult(null); to('running'); }
    r.times.push(at - r.start);
    setCount(r.times.length);
  }, [to]);

  useEffect(() => {
    if (state !== 'running') return;
    const id = setInterval(() => {
      const gone = (performance.now() - run.current.start) / 1000;
      setLeft(Math.max(0, seconds - gone));
      if (gone < seconds) return;
      clearInterval(id);
      const s = clickSummary(run.current.times, seconds);
      setRecords(old => (s.cps > (old[key] ?? 0) ? { ...old, [key]: s.cps } : old));
      setResult({ ...s, record: s.cps > (best ?? 0) });
      setCount(s.clicks);
      to('pause');
    }, 30);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, seconds]);

  useEffect(() => {
    if (state !== 'pause') return;
    const id = setTimeout(() => to('done'), PAUSE);
    return () => clearTimeout(id);
  }, [state, to]);

  useEffect(() => {
    if (mode !== 'space') return;
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      e.preventDefault(); // no scrolling, no pressing of the button that has the focus
      if (!e.repeat) hit(e.timeStamp || performance.now());
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') e.preventDefault(); };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); };
  }, [mode, hit]);

  const nf = (n: number, d = 1) => n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const running = state === 'running';
  const top = result ? Math.max(1, ...result.perSecond) : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <div className="space-y-1"><p className="text-sm font-semibold">{t.length}</p><Segmented label={t.length} value={String(seconds)} onChange={v => setSeconds(+v)} disabled={running} options={LENGTHS.map(n => ({ value: String(n), label: t.s(n) }))} /></div>
        <div className="space-y-1"><p className="text-sm font-semibold">{t.input}</p><Segmented label={t.input} value={mode} onChange={setMode} disabled={running} options={[{ value: 'click', label: t.click }, { value: 'space', label: t.space }]} /></div>
      </div>

      <button type="button" data-testid="pad" onPointerDown={e => { if (mode === 'click' && (e.pointerType !== 'mouse' || e.button === 0)) hit(e.timeStamp || performance.now()); }}
        onKeyDown={e => { if (mode === 'click' && e.key === 'Enter' && !e.repeat) hit(e.timeStamp || performance.now()); }} onContextMenu={e => e.preventDefault()}
        className={`flex h-64 w-full touch-none select-none flex-col items-center justify-center gap-2 border-2 border-border text-center shadow-brutal ${running ? 'bg-accent text-accent-foreground' : state === 'pause' ? 'bg-muted text-muted-foreground' : 'bg-muted'}`}>
        <span className="text-6xl font-black tabular-nums" data-testid="count">{count}</span>
        <span className="text-lg font-bold">{running ? t.go : state === 'pause' ? t.wait : mode === 'click' ? t.startClick : t.startSpace}</span>
        <span className="text-sm tabular-nums">{running ? `${nf(left)} ${t.left}` : t.s(seconds)}</span>
      </button>

      {result && (
        <section data-testid="result" aria-live="polite" className="space-y-3">
          <h2 className="text-sm font-black uppercase tracking-wide">{t.result}</h2>
          <p><b className="text-4xl font-black">{nf(result.cps)}</b> <span className="font-bold">CPS</span> <span className="text-sm">({t.cps})</span></p>
          <p className="font-bold">{t.levels[level(result.cps)]}{result.record && <span className="ml-2 border-2 border-border bg-yellow-300 px-2 py-0.5 text-sm text-black">{t.record}</span>}</p>
          <p className="text-sm">{t.hits(result.clicks)} · {t.peak}: {result.peak}{result.medianGap !== null && ` · ${t.gap}: ${nf(result.medianGap, 0)} ms`}</p>
          {seconds > 1 && (
            <figure className="space-y-1"><figcaption className="text-sm font-semibold">{t.each}</figcaption>
              <div className="flex h-24 items-end gap-px border-b-2 border-border">{result.perSecond.map((n, i) => <div key={i} title={`${t.second} ${i + 1}: ${n}`} className="min-w-0 flex-1 bg-accent text-center text-xs text-accent-foreground" style={{ height: `${(n / top) * 100}%` }}>{seconds <= 10 && n > 0 ? n : ''}</div>)}</div>
            </figure>
          )}
          <Button onClick={reset} disabled={state === 'pause'}><RotateCcw className="h-4 w-4" />{t.again}</Button>
        </section>
      )}

      <section className="space-y-2 text-sm">
        <h2 className="font-black uppercase tracking-wide">{t.best}</h2>
        <ul data-testid="records" className="flex flex-wrap gap-2">{LENGTHS.map(n => <li key={n} className="border-2 border-border px-3 py-1">{t.s(n)}: <b>{records[`${mode}-${n}`] ? `${nf(records[`${mode}-${n}`])} CPS` : t.none}</b></li>)}</ul>
        {Object.keys(records).length > 0 && <button type="button" className="font-bold underline" onClick={() => setRecords({})}>{t.forget}</button>}
      </section>
      <p className="text-sm text-muted-foreground">{t.note}</p>
    </div>
  );
}
