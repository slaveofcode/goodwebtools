import { useCallback, useEffect, useRef, useState } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import { useStored } from '@/hooks/useStored';
import { delayMs, judge, reactionStats, ROUNDS } from '@/tools/testers/reaction.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    kind: 'React to', see: 'Colour', hear: 'Sound', start: 'Start', startHint: (n: number) => `${n} rounds. Click, tap or press the spacebar as soon as the signal comes.`, soundHint: 'Turn the sound on first. You will hear a short beep.',
    wait: 'Wait…', waitSee: 'React when this turns green', waitHear: 'React when you hear the beep', now: 'NOW!', early: 'Too soon!', earlyHint: 'That was before the signal, so this round does not count. Click to try it again.', late: 'No reaction for three seconds. Click to try this round again.', next: (a: number, b: number) => `Round ${a} of ${b}. Click for the next one.`, done: 'Finished. Click to start again.',
    round: 'Round', median: 'Median of five', best: 'Fastest', worst: 'Slowest', record: 'New personal best!', bests: 'Best median', none: 'none yet', forget: 'Forget my records', hidden: 'The test stopped because you left the page.',
    about: 'What is normal?', aboutText: 'In laboratory tests, young adults need about 0.18 to 0.2 seconds for a light and 0.14 to 0.16 seconds for a sound. Expect more here, often 0.2 to 0.3 seconds, because the screen, the mouse and the browser add their own delay. Bluetooth headphones can add 0.1 seconds or much more to the sound test, so use a cable or the built-in speaker.',
    not: 'This is a game and a comparison with yourself, not a medical test. Tiredness, age, alcohol and the device all change the result.',
  },
  id: {
    kind: 'Reaksi terhadap', see: 'Warna', hear: 'Suara', start: 'Mulai', startHint: (n: number) => `${n} putaran. Klik, ketuk, atau tekan spasi begitu tandanya muncul.`, soundHint: 'Nyalakan suara lebih dulu. Anda akan mendengar bip singkat.',
    wait: 'Tunggu…', waitSee: 'Bereaksilah saat kotak ini menjadi hijau', waitHear: 'Bereaksilah saat mendengar bip', now: 'SEKARANG!', early: 'Terlalu cepat!', earlyHint: 'Itu sebelum ada tanda, jadi putaran ini tidak dihitung. Klik untuk mengulanginya.', late: 'Tidak ada reaksi selama tiga detik. Klik untuk mengulangi putaran ini.', next: (a: number, b: number) => `Putaran ${a} dari ${b}. Klik untuk berikutnya.`, done: 'Selesai. Klik untuk mulai lagi.',
    round: 'Putaran', median: 'Median dari lima', best: 'Tercepat', worst: 'Paling lambat', record: 'Rekor pribadi baru!', bests: 'Median terbaik', none: 'belum ada', forget: 'Hapus rekor saya', hidden: 'Tes berhenti karena Anda meninggalkan halaman.',
    about: 'Berapa yang normal?', aboutText: 'Dalam tes laboratorium, orang dewasa muda butuh sekitar 0,18 sampai 0,2 detik untuk cahaya dan 0,14 sampai 0,16 detik untuk suara. Di sini biasanya lebih lama, sering 0,2 sampai 0,3 detik, karena layar, mouse, dan browser menambah jedanya sendiri. Headphone Bluetooth bisa menambah 0,1 detik atau jauh lebih banyak pada tes suara, jadi pakai kabel atau speaker bawaan.',
    not: 'Ini permainan dan pembanding dengan diri sendiri, bukan tes medis. Rasa lelah, usia, alkohol, dan perangkat memengaruhi hasilnya.',
  },
};

type Kind = 'see' | 'hear';
type State = 'idle' | 'wait' | 'now' | 'early' | 'late' | 'next' | 'done';
type Records = Partial<Record<Kind, number>>;
const isRecords = (v: unknown): v is Records => !!v && typeof v === 'object' && Object.values(v).every(n => typeof n === 'number' && n > 0);

export default function ReactionTest({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [kind, setKind] = useState<Kind>('see');
  const [state, setStateRaw] = useState<State>('idle');
  const [times, setTimes] = useState<number[]>([]);
  const [left, setLeft] = useState(false);
  const [record, setRecord] = useState(false);
  const [records, setRecords] = useStored<Records>('gwt:reaction-records', {}, isRecords);
  const now = useRef<State>('idle');
  const signal = useRef(Infinity);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const audio = useRef<AudioContext | null>(null);
  const beep = useRef<OscillatorNode | null>(null);

  const setState = useCallback((s: State) => { now.current = s; setStateRaw(s); }, []);
  const quiet = () => { try { beep.current?.stop(); } catch { /* already over */ } beep.current = null; };
  const stop = useCallback(() => { clearTimeout(timer.current); quiet(); signal.current = Infinity; }, []);
  const reset = useCallback(() => { stop(); setTimes([]); setRecord(false); setState('idle'); }, [stop, setState]);

  // The colour counts from the moment the browser paints it.
  useEffect(() => {
    if (state !== 'now') return;
    let frame = 0;
    if (kind === 'see') frame = requestAnimationFrame(ts => { signal.current = ts; });
    timer.current = setTimeout(() => { stop(); setState('late'); }, 3000);
    return () => { cancelAnimationFrame(frame); clearTimeout(timer.current); };
  }, [state, kind, stop, setState]);

  useEffect(() => {
    const hide = () => { if (document.hidden && (now.current === 'wait' || now.current === 'now')) { reset(); setLeft(true); } };
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); stop(); void audio.current?.close(); audio.current = null; };
  }, [reset, stop]);

  const begin = () => {
    stop();
    setLeft(false);
    setState('wait');
    const wait = delayMs(Math.random());
    if (kind === 'hear') {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = (audio.current ??= new Ctx());
      void ctx.resume();
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.4;
      osc.connect(gain).connect(ctx.destination);
      const at = ctx.currentTime + wait / 1000;
      osc.start(at);
      osc.stop(at + 0.25);
      beep.current = osc;
      signal.current = performance.now() + wait + ((ctx.outputLatency || ctx.baseLatency || 0) * 1000);
    }
    timer.current = setTimeout(() => setState('now'), wait);
  };

  const react = (at: number) => {
    const s = now.current;
    if (s === 'wait' || s === 'now') {
      const ms = at - signal.current;
      const verdict = judge(ms);
      stop();
      if (verdict !== 'ok') { setState(verdict); return; }
      const all = [...times, ms];
      setTimes(all);
      if (all.length < ROUNDS) { setState('next'); return; }
      const { median } = reactionStats(all)!;
      const old = records[kind];
      setRecord(old === undefined || median < old);
      if (old === undefined || median < old) setRecords(r => ({ ...r, [kind]: median }));
      setState('done');
      return;
    }
    if (s === 'idle' || s === 'done') { setTimes([]); setRecord(false); }
    begin();
  };

  const nf = (n: number) => Math.round(n).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
  const stats = state === 'done' ? reactionStats(times) : null;
  const last = times[times.length - 1];
  // In the sound test the box keeps quiet, or people would react to the colour.
  const green = state === 'now' && kind === 'see';
  const shown = state === 'now' && kind === 'hear' ? 'wait' : state;
  const text: Record<State, [string, string]> = {
    idle: [t.start, `${t.startHint(ROUNDS)}${kind === 'hear' ? ` ${t.soundHint}` : ''}`],
    wait: [t.wait, kind === 'see' ? t.waitSee : t.waitHear], now: [t.now, ''], early: [t.early, t.earlyHint], late: ['…', t.late],
    next: [last === undefined ? '' : `${nf(last)} ms`, t.next(times.length, ROUNDS)], done: [last === undefined ? '' : `${nf(last)} ms`, t.done],
  };

  return (
    <div className="space-y-5">
      <Segmented label={t.kind} value={kind} onChange={k => { setKind(k); reset(); }} options={[{ value: 'see', label: t.see }, { value: 'hear', label: t.hear }]} />
      <button type="button" data-testid="pad" data-state={state} aria-live="assertive" onContextMenu={e => e.preventDefault()}
        onPointerDown={e => { if (e.pointerType !== 'mouse' || e.button === 0) react(e.timeStamp || performance.now()); }}
        onKeyDown={e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (!e.repeat) react(e.timeStamp || performance.now()); }}
        className={`flex h-72 w-full touch-none select-none flex-col items-center justify-center gap-3 border-2 border-border p-4 text-center shadow-brutal ${green ? 'bg-green-400 text-black' : shown === 'wait' ? 'bg-red-600 text-white' : 'bg-muted'}`}>
        <span className="text-5xl font-black tabular-nums">{text[shown][0]}</span>
        <span className="max-w-md text-base font-bold">{text[shown][1]}</span>
      </button>
      {left && <p role="status" className="text-sm font-semibold">{t.hidden}</p>}

      <ol data-testid="rounds" className="grid grid-cols-5 gap-1 text-center text-sm">
        {Array.from({ length: ROUNDS }, (_, i) => <li key={i} aria-label={`${t.round} ${i + 1}`} className="border-2 border-border py-2 font-bold tabular-nums">{times[i] === undefined ? '–' : nf(times[i])}</li>)}
      </ol>

      {stats && (
        <section data-testid="result" className="space-y-1">
          <p className="text-sm font-semibold">{t.median}</p>
          <p><b className="text-4xl font-black">{nf(stats.median)} ms</b>{record && <span className="ml-3 border-2 border-border bg-yellow-300 px-2 py-0.5 text-sm font-bold text-black">{t.record}</span>}</p>
          <p className="text-sm">{t.best}: {nf(stats.best)} ms · {t.worst}: {nf(stats.worst)} ms</p>
        </section>
      )}
      <p data-testid="records" className="text-sm">{t.bests}: {t.see} <b>{records.see ? `${nf(records.see)} ms` : t.none}</b> · {t.hear} <b>{records.hear ? `${nf(records.hear)} ms` : t.none}</b>
        {(records.see || records.hear) && <button type="button" className="ml-3 font-bold underline" onClick={() => setRecords({})}>{t.forget}</button>}</p>
      <section className="space-y-1 text-sm"><h2 className="font-black uppercase tracking-wide">{t.about}</h2><p>{t.aboutText}</p><p className="text-muted-foreground">{t.not}</p></section>
    </div>
  );
}
