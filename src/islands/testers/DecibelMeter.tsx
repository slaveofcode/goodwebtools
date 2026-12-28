import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, RotateCcw, Square } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useStored } from '@/hooks/useStored';
import { DEFAULT_OFFSET, Meter, safeHours, weightingGain, zone } from '@/tools/testers/decibel.lib';
import { dbfs, rms } from '@/tools/testers/mic-level.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    start: 'Start measuring', stop: 'Stop', reset: 'Start over', now: 'Now', min: 'Minimum', avg: 'Average', max: 'Maximum', chart: 'Last 60 seconds',
    guess: 'This is an estimate. Microphones differ by 10 dB or more, and phones may limit loud sounds. Without calibration, use it only to compare louder with quieter.', tuned: (n: string) => `Adjusted by ${n} dB with your calibration.`,
    err: { denied: 'The microphone was refused. Allow it in the address bar or the browser settings, then try again.', none: 'No microphone was found. Connect one and try again.', other: 'The microphone could not be opened. Another app may be using it.' },
    silent: 'The microphone sends complete silence. It may be muted or switched off.', agc: 'This browser keeps its automatic volume control on, so loud sounds are made softer and the reading is less reliable.',
    zones: { quiet: 'Quiet', normal: 'Like a conversation', loud: 'Loud', harmful: 'Can harm your hearing over time' },
    limit: (time: string) => `At this average, the US institute NIOSH recommends no more than ${time} a day at work.`, h: 'hours', m: 'minutes', s: 'seconds',
    cal: 'Calibration', calHint: 'Measure the same steady sound with a real sound level meter next to this device, then move the slider until both show the same number.', offset: 'Correction', back: 'Back to zero', weight: 'Weighting', a: 'dBA (like the ear)', z: 'dB (flat)',
    table: 'To compare', rows: [['about 40 dB', 'humming refrigerator'], ['about 60 dB', 'normal conversation'], ['up to 70 dBA', 'generally safe for hearing'], ['85–90 dBA', 'lawn mower, power tools; people must raise their voice'], ['120 dB and more', 'one loud moment can cause damage']],
    source: 'Figures from the US health agencies CDC, NIOSH and NIDCD, read in December 2026.', note: 'The sound is measured in your browser and is neither recorded nor sent. This is not a legal or medical measurement: for noise at work or a dispute, use a certified meter.',
  },
  id: {
    start: 'Mulai mengukur', stop: 'Berhenti', reset: 'Ulang dari nol', now: 'Sekarang', min: 'Minimum', avg: 'Rata-rata', max: 'Maksimum', chart: '60 detik terakhir',
    guess: 'Ini perkiraan. Mikrofon bisa berbeda 10 dB atau lebih, dan HP kadang membatasi suara keras. Tanpa kalibrasi, pakai hanya untuk membandingkan mana yang lebih keras atau lebih pelan.', tuned: (n: string) => `Disesuaikan ${n} dB dengan kalibrasi Anda.`,
    err: { denied: 'Izin mikrofon ditolak. Izinkan di bilah alamat atau pengaturan browser, lalu coba lagi.', none: 'Mikrofon tidak ditemukan. Sambungkan lalu coba lagi.', other: 'Mikrofon tidak bisa dibuka. Mungkin sedang dipakai aplikasi lain.' },
    silent: 'Mikrofon tidak mengirim suara sama sekali. Mungkin dibisukan atau dimatikan.', agc: 'Browser ini tetap mengatur volume secara otomatis, jadi suara keras dibuat lebih pelan dan hasilnya kurang bisa diandalkan.',
    zones: { quiet: 'Tenang', normal: 'Seperti percakapan', loud: 'Bising', harmful: 'Lama-lama bisa merusak pendengaran' },
    limit: (time: string) => `Pada rata-rata ini, lembaga NIOSH di AS menyarankan paling lama ${time} per hari di tempat kerja.`, h: 'jam', m: 'menit', s: 'detik',
    cal: 'Kalibrasi', calHint: 'Ukur suara stabil yang sama dengan sound level meter asli di sebelah perangkat ini, lalu geser slider sampai angkanya sama.', offset: 'Koreksi', back: 'Kembali ke nol', weight: 'Pembobotan', a: 'dBA (seperti telinga)', z: 'dB (rata)',
    table: 'Sebagai pembanding', rows: [['sekitar 40 dB', 'dengung kulkas'], ['sekitar 60 dB', 'percakapan biasa'], ['sampai 70 dBA', 'umumnya aman untuk pendengaran'], ['85–90 dBA', 'mesin potong rumput, perkakas listrik; orang harus mengeraskan suara'], ['120 dB ke atas', 'satu suara keras saja bisa merusak']],
    source: 'Angka dari lembaga kesehatan AS CDC, NIOSH, dan NIDCD, dibaca pada Desember 2026.', note: 'Suara diukur di browser Anda, tidak direkam dan tidak dikirim. Ini bukan pengukuran hukum atau medis: untuk kebisingan di tempat kerja atau sengketa, pakai sound level meter bersertifikat.',
  },
};
type Err = keyof typeof TR.en.err;

const COLOR = { quiet: 'bg-green-400', normal: 'bg-lime-300', loud: 'bg-amber-300', harmful: 'bg-red-400' };
const isOffset = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= 40;
interface View { now: number; min: number; avg: number; max: number; seconds: number }

export default function DecibelMeter({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [state, setState] = useState<'off' | 'opening' | 'on'>('off');
  const [error, setError] = useState<Err | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [silent, setSilent] = useState(false);
  const [agc, setAgc] = useState(false);
  const [offset, setOffset] = useStored<number>('gwt:decibel-offset', 0, isOffset);
  const [flat, setFlat] = useState(false);
  const live = useRef<{ stream: MediaStream; ctx: AudioContext; timer: ReturnType<typeof setInterval> } | null>(null);
  const meter = useRef(new Meter());
  const isFlat = useRef(flat);
  isFlat.current = flat;
  const run = useRef(0);

  const close = useCallback(() => {
    run.current++;
    const l = live.current;
    live.current = null;
    if (!l) return;
    clearInterval(l.timer);
    l.stream.getTracks().forEach(tr => tr.stop());
    l.ctx.close().catch(() => { /* already closed */ });
  }, []);
  useEffect(() => close, [close]);
  const clear = useCallback(() => { meter.current = new Meter(); setView(null); setHistory([]); }, []);

  const start = async () => {
    close();
    const mine = run.current;
    setError(null); setSilent(false); setAgc(false); setState('opening'); clear();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError');
      // Anything that changes the volume would spoil the reading.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (mine !== run.current) { stream.getTracks().forEach(tr => tr.stop()); return; }
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      await ctx.resume();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const wave = new Float32Array(analyser.fftSize), bins = new Float32Array(analyser.frequencyBinCount);
      const track = stream.getAudioTracks()[0];
      setAgc(track?.getSettings?.().autoGainControl === true);
      track?.addEventListener('ended', () => { close(); setState('off'); });
      // The first moments hold the click of the microphone switching on.
      const from = performance.now() + 400;
      let last = from, second = from, quiet = 0;
      const timer = setInterval(() => {
        const at = performance.now();
        if (at < from) return;
        analyser.getFloatTimeDomainData(wave);
        const level = dbfs(rms(wave));
        const dt = Math.min(1, (at - last) / 1000);
        last = at;
        if (!Number.isFinite(level)) { quiet += dt; if (quiet > 1.5) setSilent(true); return; }
        quiet = 0;
        setSilent(false);
        analyser.getFloatFrequencyData(bins);
        const m = meter.current;
        m.add(level + (isFlat.current ? 0 : weightingGain(bins, ctx.sampleRate)) + DEFAULT_OFFSET, dt);
        if (m.now === null) return;
        const v = { now: m.now, min: m.min!, avg: m.average!, max: m.max!, seconds: m.seconds };
        setView(v);
        if (at - second >= 250) { second = at; setHistory(h => [...h.slice(-239), v.now]); }
      }, 80);
      live.current = { stream, ctx, timer };
      setState('on');
    } catch (e) {
      close();
      setState('off');
      const name = e instanceof DOMException ? e.name : '';
      setError(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'none' : 'other');
    }
  };
  const stop = () => { close(); setState('off'); };

  const nf = (n: number, d = 1) => n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const unit = flat ? 'dB' : 'dBA';
  const fix = (n: number) => Math.max(0, n + offset);
  const now = view && fix(view.now);
  const hours = view && view.seconds >= 3 && !flat ? safeHours(fix(view.avg)) : null;
  const time = hours === null ? '' : hours >= 1 ? `${nf(hours, hours % 1 ? 1 : 0)} ${t.h}` : hours * 60 >= 1 ? `${nf(hours * 60, 0)} ${t.m}` : `${nf(hours * 3600, 0)} ${t.s}`;
  const y = (db: number) => 100 - Math.max(0, Math.min(100, ((db - 20) / 90) * 100));
  const h2 = 'text-sm font-black uppercase tracking-wide';

  return (
    <div className="space-y-5">
      {error && <Alert variant="error">{t.err[error]}</Alert>}
      <div className={`border-2 border-border p-5 text-center shadow-brutal ${now === null ? 'bg-muted' : `${COLOR[zone(now)]} text-black`}`}>
        <p className="text-sm font-semibold">{t.now}</p>
        <p data-testid="now" className="text-6xl font-black tabular-nums">{now === null ? '–' : nf(now, 0)} <span className="text-2xl">{unit}</span></p>
        <p className="min-h-[1.5rem] font-bold">{now === null ? '' : t.zones[zone(now)]}</p>
      </div>
      <dl data-testid="stats" className="grid grid-cols-3 gap-2 text-center">
        {([[t.min, view?.min], [t.avg, view?.avg], [t.max, view?.max]] as const).map(([k, v]) => <div key={k} className="border-2 border-border bg-muted p-2"><dt className="text-xs font-semibold">{k}</dt><dd className="text-2xl font-black tabular-nums">{v === undefined ? '–' : nf(fix(v), 0)}</dd></div>)}
      </dl>
      <div className="flex flex-wrap gap-3">
        {state === 'off' ? <Button onClick={() => void start()}><Mic className="h-4 w-4" />{t.start}</Button> : <Button onClick={stop}><Square className="h-4 w-4" />{t.stop}</Button>}
        {view && <Button variant="secondary" onClick={clear}><RotateCcw className="h-4 w-4" />{t.reset}</Button>}
      </div>
      {silent && <Alert variant="error">{t.silent}</Alert>}
      {agc && <p className="text-sm font-semibold">{t.agc}</p>}
      <p className="border-2 border-border bg-amber-300 p-3 text-sm font-medium text-black">{t.guess}{offset !== 0 && ` ${t.tuned(`${offset > 0 ? '+' : ''}${nf(offset, 0)}`)}`}</p>
      {hours !== null && <p data-testid="limit" className="text-sm font-bold">{t.limit(time)}</p>}

      {history.length > 1 && (
        <figure className="space-y-1"><figcaption className="text-sm font-semibold">{t.chart}</figcaption>
          <svg viewBox="0 0 240 100" preserveAspectRatio="none" className="h-32 w-full border-2 border-border bg-muted" role="img" aria-label={t.chart}>
            {[40, 60, 85].map(d => <line key={d} x1="0" x2="240" y1={y(d)} y2={y(d)} stroke="currentColor" strokeOpacity="0.3" strokeDasharray={d === 85 ? undefined : '3 3'} vectorEffect="non-scaling-stroke" />)}
            <polyline points={history.map((v, i) => `${240 - history.length + i + 1},${y(fix(v)).toFixed(1)}`).join(' ')} fill="none" stroke="#7c3aed" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          <p className="text-xs text-muted-foreground">– – 40, 60 · —— 85 {unit}</p>
        </figure>
      )}

      <section className="space-y-2 text-sm">
        <h2 className={h2}>{t.cal}</h2>
        <p>{t.calHint}</p>
        <label className="block space-y-1"><span className="font-semibold">{t.offset}: {offset > 0 ? '+' : ''}{nf(offset, 0)} dB</span><input type="range" aria-label={t.offset} min={-40} max={40} step={1} value={offset} onChange={e => setOffset(+e.target.value)} className="w-full accent-accent" /></label>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2"><span className="font-semibold">{t.weight}</span><select value={flat ? 'z' : 'a'} onChange={e => { setFlat(e.target.value === 'z'); clear(); }} className="border-2 border-border bg-muted p-2"><option value="a">{t.a}</option><option value="z">{t.z}</option></select></label>
          {offset !== 0 && <button type="button" className="font-bold underline" onClick={() => setOffset(0)}>{t.back}</button>}
        </div>
      </section>

      <section className="space-y-2 text-sm">
        <h2 className={h2}>{t.table}</h2>
        <table className="w-full border-2 border-border"><tbody>{t.rows.map(([a, b]) => <tr key={a} className="border-b border-border/30 last:border-0"><th className="w-2/5 p-2 text-left">{a}</th><td className="p-2">{b}</td></tr>)}</tbody></table>
        <p className="text-xs text-muted-foreground">{t.source}</p>
      </section>
      <p className="text-sm text-muted-foreground">{t.note}</p>
    </div>
  );
}
