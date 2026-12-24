import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw, Square } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  startSession, answer, tick, currentPair, visibleDigit, remainingMs, results, interpret, newSeed, totalMs,
  KRAEPELIN_PRESETS, PAULI_PRESETS, DEFAULT_LENGTH,
  type SessionConfig, type SessionState, type TestMode, type Interpretation,
} from '@/tools/calculators/kraepelin.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    intro: 'Practise the Kraepelin and Pauli tests used in job and school selection in Indonesia: add each pair of adjacent digits and type only the last digit of the sum (7 + 8 = 15 → 5). Use the number pad or your keyboard.',
    note: 'This is for practice only. It is not a psychological assessment, and the indicators below are not norms from any official test.',
    kraepelin: 'Kraepelin', pauli: 'Pauli', mode: 'Test',
    kHelp: 'Columns of digits. Each column lasts a fixed time, then the next column starts automatically, like the real test. Work from the bottom of the column up.',
    pHelp: 'One long sheet of digits, timed in minutes. A marker appears every 3 minutes, like the line you draw on the real Pauli sheet. Work from the top down.',
    practice: 'Practice (10 columns)', full: 'Full test (50 columns)', custom: 'Custom', columns: 'Columns', seconds: 'Seconds per column', minutes: 'Minutes', min: (n: number) => `${n} min`,
    duration: (ms: number) => `Takes ${fmtDuration(ms, 'en')}.`,
    start: 'Start', stop: 'Stop', again: 'Try again', column: 'Column', interval: 'Interval', timeLeft: 'Time left',
    marker: 'Marker: next 3 minutes', pad: 'Number pad',
    results: 'Your results', answered: 'Answers', correct: 'Correct', wrong: 'Wrong', accuracy: 'Accuracy',
    chartK: 'Answers per column', chartP: 'Answers per 3-minute interval', table: 'Show as a table', count: 'Answers',
    panker: 'Speed (panker)', pankerHelp: 'Average answers per column. Higher means you work faster.',
    tianker: 'Errors (tianker)', tiankerHelp: 'Number of wrong answers. Lower is better: it shows how careful you are.',
    janker: 'Stability (janker)', jankerHelp: 'The gap between your best and your worst column. A small gap means a steady pace.',
    hanker: 'Endurance (hanker)', hankerHelp: 'Your second-half average minus your first-half average. Zero or above means you kept going without tiring.',
    acc: { high: 'Very accurate', good: 'Good accuracy', low: 'Many mistakes: slow down a little' } as Record<Interpretation['accuracy'], string>,
    stab: { steady: 'Steady pace', fair: 'Fairly steady', uneven: 'Uneven pace' } as Record<Interpretation['stability'], string>,
    endu: { improving: 'Got faster towards the end', steady: 'Kept the same pace', slowing: 'Slowed down towards the end' } as Record<Interpretation['endurance'], string>,
  },
  id: {
    intro: 'Latih tes Kraepelin dan Pauli yang dipakai dalam seleksi kerja dan sekolah di Indonesia: jumlahkan setiap pasangan angka yang berdekatan dan ketik digit terakhir hasilnya saja (7 + 8 = 15 → 5). Gunakan tombol angka di layar atau keyboard.',
    note: 'Ini hanya untuk latihan. Ini bukan asesmen psikologi, dan indikator di bawah bukan norma dari tes resmi mana pun.',
    kraepelin: 'Kraepelin', pauli: 'Pauli', mode: 'Tes',
    kHelp: 'Lajur-lajur angka. Setiap lajur berlangsung dalam waktu tertentu, lalu lajur berikutnya dimulai otomatis, seperti tes aslinya. Kerjakan dari bawah ke atas.',
    pHelp: 'Satu lembar angka yang panjang, diukur dalam menit. Penanda muncul setiap 3 menit, seperti garis yang Anda buat di lembar Pauli asli. Kerjakan dari atas ke bawah.',
    practice: 'Latihan (10 lajur)', full: 'Tes penuh (50 lajur)', custom: 'Atur sendiri', columns: 'Jumlah lajur', seconds: 'Detik per lajur', minutes: 'Menit', min: (n: number) => `${n} menit`,
    duration: (ms: number) => `Durasi ${fmtDuration(ms, 'id')}.`,
    start: 'Mulai', stop: 'Berhenti', again: 'Coba lagi', column: 'Lajur', interval: 'Interval', timeLeft: 'Sisa waktu',
    marker: 'Penanda: 3 menit berikutnya', pad: 'Tombol angka',
    results: 'Hasil Anda', answered: 'Jawaban', correct: 'Benar', wrong: 'Salah', accuracy: 'Ketelitian',
    chartK: 'Jawaban per lajur', chartP: 'Jawaban per interval 3 menit', table: 'Tampilkan sebagai tabel', count: 'Jawaban',
    panker: 'Kecepatan (panker)', pankerHelp: 'Rata-rata jawaban per lajur. Makin tinggi, makin cepat Anda bekerja.',
    tianker: 'Kesalahan (tianker)', tiankerHelp: 'Jumlah jawaban salah. Makin rendah makin baik: ini menunjukkan ketelitian Anda.',
    janker: 'Kestabilan (janker)', jankerHelp: 'Selisih lajur terbaik dan terburuk Anda. Selisih kecil berarti tempo kerja stabil.',
    hanker: 'Ketahanan (hanker)', hankerHelp: 'Rata-rata paruh kedua dikurangi rata-rata paruh pertama. Nol atau lebih berarti Anda bertahan tanpa kelelahan.',
    acc: { high: 'Sangat teliti', good: 'Cukup teliti', low: 'Banyak salah: sedikit pelan-pelan saja' } as Record<Interpretation['accuracy'], string>,
    stab: { steady: 'Tempo stabil', fair: 'Cukup stabil', uneven: 'Tempo naik-turun' } as Record<Interpretation['stability'], string>,
    endu: { improving: 'Makin cepat menjelang akhir', steady: 'Tempo tetap terjaga', slowing: 'Melambat menjelang akhir' } as Record<Interpretation['endurance'], string>,
  },
};
type T = typeof TR.en;

function fmtDuration(ms: number, lang: 'en' | 'id'): string {
  const s = Math.round(ms / 1000), m = Math.floor(s / 60), r = s % 60;
  if (lang === 'id') return [m ? `${m} menit` : '', r ? `${r} detik` : ''].filter(Boolean).join(' ');
  return [m ? `${m} min` : '', r ? `${r} s` : ''].filter(Boolean).join(' ');
}
const clock = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n) || lo));

type Preset = 'practice' | 'full' | 'custom';

export default function TesKraepelin({ lang = 'en' }: { lang?: Lang }) {
  const t: T = lang === 'id' ? TR.id : TR.en;
  const [mode, setMode] = useState<TestMode>('kraepelin');
  const [preset, setPreset] = useState<Preset>('practice');
  const [customCols, setCustomCols] = useState(20);
  const [customSecs, setCustomSecs] = useState(15);
  const [pauliMin, setPauliMin] = useState<number | 'custom'>(6);
  const [customMin, setCustomMin] = useState(10);
  const [session, setSession] = useState<SessionState | null>(null);
  const [now, setNow] = useState(0);
  const [markerAt, setMarkerAt] = useState(-1);

  const config: SessionConfig = useMemo(() => {
    if (mode === 'pauli') return { mode, seed: 0, columns: 0, columnSeconds: 0, length: 0, minutes: pauliMin === 'custom' ? clamp(customMin, 1, 120) : pauliMin, markerMinutes: 3 };
    const p = preset === 'custom' ? { columns: clamp(customCols, 1, 60), columnSeconds: clamp(customSecs, 5, 60) } : KRAEPELIN_PRESETS.find(x => x.id === preset)!;
    return { mode, seed: 0, columns: p.columns, columnSeconds: p.columnSeconds, length: DEFAULT_LENGTH, minutes: 0, markerMinutes: 3 };
  }, [mode, preset, customCols, customSecs, pauliMin, customMin]);

  const running = !!session && !session.finished;
  const runRef = useRef<HTMLDivElement>(null);
  // Bring the whole sheet and number pad into view when a test starts (phones).
  useEffect(() => { if (running) runRef.current?.scrollIntoView?.({ block: 'end' }); }, [running]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      setSession(s => (s ? tick(s, n) : s));
    }, 200);
    return () => window.clearInterval(id);
  }, [running]);

  // Pauli: flash the 3-minute marker when a new interval starts.
  const interval = session?.column ?? 0;
  useEffect(() => {
    if (session?.config.mode === 'pauli' && interval > 0) setMarkerAt(Date.now());
  }, [interval, session?.config.mode]);

  const start = () => {
    const n = Date.now();
    setNow(n);
    setMarkerAt(-1);
    setSession(startSession({ ...config, seed: newSeed() }, n));
  };
  const stop = () => setSession(s => (s ? { ...s, finished: true, buckets: s.buckets.slice(0, s.column + 1) } : s));
  const press = useCallback((d: number) => setSession(s => (s && !s.finished ? answer(s, d, Date.now()) : s)), []);

  useEffect(() => {
    if (!running) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); press(Number(e.key)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [running, press]);

  if (session && session.finished) return <ResultsView t={t} s={session} onAgain={() => setSession(null)} />;

  if (session) {
    const s = session, cfg = s.config, k = cfg.mode === 'kraepelin';
    const [a, b] = currentPair(s);
    // The digits around the current pair. Kraepelin is worked bottom-up, so higher indices sit on top.
    const lo = Math.max(0, s.pos - 2);
    const hi = k ? Math.min(cfg.length - 1, s.pos + 3) : s.pos + 3;
    const idx = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
    if (k) idx.reverse();
    const given = new Map(s.last.map(x => [x.pos, x]));
    const showMarker = !k && markerAt > 0 && now - markerAt < 2500;
    return (
      <div ref={runRef} className="mx-auto max-w-md space-y-3 pb-2" data-testid="kr-running">
        <div className="flex items-center justify-between border-2 border-border bg-muted px-3 py-2 text-sm font-bold">
          <span data-testid="kr-column">{k ? t.column : t.interval} {s.column + 1} / {s.buckets.length}</span>
          <span className="tabular-nums" aria-label={t.timeLeft}>{clock(remainingMs(s, now))}</span>
        </div>
        {showMarker && <div role="status" className="border-2 border-border bg-accent px-3 py-1 text-center text-sm font-bold text-accent-foreground">{t.marker}</div>}
        <div className="flex justify-center" aria-live="off">
          <ol className="flex w-28 flex-col items-center font-mono text-2xl tabular-nums sm:text-3xl">
            {idx.map((i, n) => {
              const pairPos = k ? i - 1 : i; // the answer slot that follows this digit
              const isA = i === s.pos, isB = i === s.pos + 1;
              const slot = n < idx.length - 1 ? pairPos : null;
              const g = slot !== null ? given.get(slot) : undefined;
              return (
                <li key={i} className="flex flex-col items-center">
                  <span data-testid={isA ? 'pair-a' : isB ? 'pair-b' : undefined} className={`px-3 leading-tight ${isA || isB ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'}`}>{visibleDigit(s, i)}</span>
                  {slot !== null && (
                    <span className={`h-5 text-sm leading-5 ${g ? (g.ok ? 'text-green-700 dark:text-green-400' : 'text-red-600') : slot === s.pos ? 'font-bold' : 'text-transparent'}`}>
                      {g ? g.given : slot === s.pos ? '?' : '·'}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <p className="sr-only" aria-live="polite">{a} + {b}</p>
        <div role="group" aria-label={t.pad} className="grid grid-cols-3 gap-2">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => (
            <button key={d} type="button" onClick={() => press(d)} className="h-14 border-2 border-border bg-muted text-2xl font-black shadow-brutal press-brutal sm:h-16">{d}</button>
          ))}
          <span />
          <button type="button" onClick={() => press(0)} className="h-14 border-2 border-border bg-muted text-2xl font-black shadow-brutal press-brutal sm:h-16">0</button>
          <span />
        </div>
        <div className="flex justify-center"><Button variant="ghost" onClick={stop}><Square className="h-4 w-4" />{t.stop}</Button></div>
      </div>
    );
  }

  const chip = (active: boolean) => active ? 'primary' as const : 'secondary' as const;
  const input = 'w-24 border-2 border-border bg-muted p-2 text-sm';
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <p className="border-2 border-border bg-muted p-3 text-xs">{t.note}</p>
      <div className="space-y-2">
        <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.mode}</span>
        <div className="flex flex-wrap gap-2">
          <Button variant={chip(mode === 'kraepelin')} aria-pressed={mode === 'kraepelin'} onClick={() => setMode('kraepelin')}>{t.kraepelin}</Button>
          <Button variant={chip(mode === 'pauli')} aria-pressed={mode === 'pauli'} onClick={() => setMode('pauli')}>{t.pauli}</Button>
        </div>
        <p className="text-sm">{mode === 'kraepelin' ? t.kHelp : t.pHelp}</p>
      </div>
      {mode === 'kraepelin' ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {(['practice', 'full', 'custom'] as Preset[]).map(p => (
              <Button key={p} variant={chip(preset === p)} aria-pressed={preset === p} onClick={() => setPreset(p)}>{t[p]}</Button>
            ))}
          </div>
          {preset === 'custom' && (
            <div className="flex flex-wrap gap-3">
              <label className="space-y-1 text-xs"><span className="block font-semibold">{t.columns}</span>
                <input className={input} type="number" min={1} max={60} value={customCols} onChange={e => setCustomCols(Number(e.target.value))} /></label>
              <label className="space-y-1 text-xs"><span className="block font-semibold">{t.seconds}</span>
                <input className={input} type="number" min={5} max={60} value={customSecs} onChange={e => setCustomSecs(Number(e.target.value))} /></label>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {PAULI_PRESETS.map(m => <Button key={m} variant={chip(pauliMin === m)} aria-pressed={pauliMin === m} onClick={() => setPauliMin(m)}>{t.min(m)}</Button>)}
            <Button variant={chip(pauliMin === 'custom')} aria-pressed={pauliMin === 'custom'} onClick={() => setPauliMin('custom')}>{t.custom}</Button>
          </div>
          {pauliMin === 'custom' && (
            <label className="space-y-1 text-xs"><span className="block font-semibold">{t.minutes}</span>
              <input className={input} type="number" min={1} max={120} value={customMin} onChange={e => setCustomMin(Number(e.target.value))} /></label>
          )}
        </div>
      )}
      <p className="text-sm text-muted-foreground">{t.duration(totalMs(config))}</p>
      <Button data-testid="kr-start" onClick={start} className="w-full sm:w-auto"><Play className="h-4 w-4" />{t.start}</Button>
    </div>
  );
}

function ResultsView({ t, s, onAgain }: { t: T; s: SessionState; onAgain: () => void }) {
  const r = results(s.buckets);
  const words = interpret(r);
  const k = s.config.mode === 'kraepelin';
  const max = Math.max(1, ...r.perBucket);
  const label = k ? t.column : t.interval;
  const tile = (name: string, value: string, help: string, verdict?: string, testId?: string) => (
    <div className="space-y-1 border-2 border-border p-3" data-testid={testId}>
      <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{name}</div>
      <div className="text-2xl font-black tabular-nums">{value}</div>
      {verdict && <div className="text-sm font-semibold">{verdict}</div>}
      <p className="text-xs text-muted-foreground">{help}</p>
    </div>
  );
  return (
    <div className="space-y-5" data-testid="kr-results">
      <h2 className="text-xl font-black">{t.results}</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="border-2 border-border p-3"><div className="text-xs font-bold uppercase text-muted-foreground">{t.answered}</div><div className="text-2xl font-black tabular-nums" data-testid="kr-answered">{r.answered}</div></div>
        <div className="border-2 border-border p-3"><div className="text-xs font-bold uppercase text-muted-foreground">{t.correct}</div><div className="text-2xl font-black tabular-nums">{r.correct}</div></div>
        <div className="border-2 border-border p-3"><div className="text-xs font-bold uppercase text-muted-foreground">{t.wrong}</div><div className="text-2xl font-black tabular-nums">{r.wrong}</div></div>
        <div className="border-2 border-border p-3"><div className="text-xs font-bold uppercase text-muted-foreground">{t.accuracy}</div><div className="text-2xl font-black tabular-nums" data-testid="kr-accuracy">{Math.round(r.accuracy)}%</div></div>
      </div>

      <figure className="space-y-2">
        <figcaption className="text-sm font-bold">{k ? t.chartK : t.chartP}</figcaption>
        <div className="flex">
          <div className="flex h-40 flex-col justify-between pr-2 text-right text-[10px] tabular-nums text-muted-foreground"><span>{max}</span><span>0</span></div>
          <div className="flex h-40 min-w-0 flex-1 items-end gap-[2px] border-b-2 border-l-2 border-border" data-testid="kr-chart">
            {r.perBucket.map((n, i) => (
              <div key={i} className="group relative flex h-full min-w-0 flex-1 items-end" title={`${label} ${i + 1}: ${n}`}>
                <div className="w-full rounded-t bg-accent" style={{ height: `${(n / max) * 100}%`, minHeight: n ? 2 : 0 }} />
              </div>
            ))}
          </div>
        </div>
        <div className="flex justify-between pl-6 text-[10px] tabular-nums text-muted-foreground"><span>1</span><span>{r.perBucket.length}</span></div>
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-semibold">{t.table}</summary>
          <table className="mt-2 text-xs tabular-nums">
            <thead><tr><th className="pr-4 text-left">{label}</th><th className="pr-4 text-right">{t.count}</th><th className="text-right">{t.wrong}</th></tr></thead>
            <tbody>{s.buckets.map((b, i) => <tr key={i}><td className="pr-4">{i + 1}</td><td className="pr-4 text-right">{b.answered}</td><td className="text-right">{b.wrong}</td></tr>)}</tbody>
          </table>
        </details>
      </figure>

      <div className="grid gap-2 sm:grid-cols-2">
        {tile(t.panker, String(r.panker), t.pankerHelp, undefined, 'kr-panker')}
        {tile(t.tianker, String(r.tianker), t.tiankerHelp, t.acc[words.accuracy])}
        {tile(t.janker, String(r.janker), t.jankerHelp, t.stab[words.stability])}
        {tile(t.hanker, `${r.hanker > 0 ? '+' : ''}${r.hanker}`, t.hankerHelp, t.endu[words.endurance])}
      </div>
      <p className="border-2 border-border bg-muted p-3 text-xs">{t.note}</p>
      <Button onClick={onAgain}><RotateCcw className="h-4 w-4" />{t.again}</Button>
    </div>
  );
}
