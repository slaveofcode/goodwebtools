import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownUp, Download, Play, Square } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { TextArea } from '@/components/ui/TextArea';
import { CopyButton } from '@/components/ui/CopyButton';
import { Segmented } from '@/components/ui/Segmented';
import { downloadService } from '@/services/download';
import { floatToWav } from '@/tools/media/tts-audio.lib';
import { MORSE, NON_ITU, encodeMorse, decodeMorse, looksLikeMorse, morseTimeline, morseDuration, renderMorse } from '@/tools/dev/morse.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    dir: 'Direction', toMorse: 'Text → Morse', toText: 'Morse → Text', text: 'Text', morse: 'Morse code', swap: 'Swap',
    phText: 'Type your message…', phMorse: '... --- ...   (space between letters, / between words)',
    skipped: (s: string) => `No Morse code exists for: ${s}. These were left out.`,
    unknown: (s: string) => `Not a known Morse group: ${s}. Shown as �.`,
    isMorse: 'This already looks like Morse code. Switch to Morse → Text to read it.',
    play: 'Play', stop: 'Stop', wav: 'Download WAV', wpm: 'Speed (words per minute)', spacing: 'Overall speed with gaps (Farnsworth)', hz: 'Tone (Hz)',
    light: 'Flash the light on screen', repeat: 'Repeat', warn: 'Flashing light: do not use it if you or someone near you has photosensitive epilepsy.',
    length: (s: string) => `Takes ${s} to send`, tooLong: 'This message takes more than 10 minutes to send. Shorten it or raise the speed to play or download it.',
    table: 'Morse code chart', note: '* Common use, not part of the international standard (ITU-R M.1677-1).', noAudio: 'This browser cannot play sound.',
  },
  id: {
    dir: 'Arah', toMorse: 'Teks → Morse', toText: 'Morse → Teks', text: 'Teks', morse: 'Kode Morse', swap: 'Tukar',
    phText: 'Ketik pesan Anda…', phMorse: '... --- ...   (spasi antar huruf, / antar kata)',
    skipped: (s: string) => `Tidak ada kode Morse untuk: ${s}. Karakter ini dilewati.`,
    unknown: (s: string) => `Bukan kelompok Morse yang dikenal: ${s}. Ditampilkan sebagai �.`,
    isMorse: 'Ini sepertinya sudah berupa kode Morse. Pindah ke Morse → Teks untuk membacanya.',
    play: 'Putar', stop: 'Berhenti', wav: 'Unduh WAV', wpm: 'Kecepatan (kata per menit)', spacing: 'Kecepatan total dengan jeda (Farnsworth)', hz: 'Nada (Hz)',
    light: 'Kedipkan cahaya di layar', repeat: 'Ulangi', warn: 'Cahaya berkedip: jangan dipakai jika Anda atau orang di dekat Anda memiliki epilepsi fotosensitif.',
    length: (s: string) => `Perlu ${s} untuk dikirim`, tooLong: 'Pesan ini perlu lebih dari 10 menit untuk dikirim. Persingkat atau naikkan kecepatannya agar bisa diputar atau diunduh.',
    table: 'Tabel kode Morse', note: '* Umum dipakai, tetapi bukan bagian dari standar internasional (ITU-R M.1677-1).', noAudio: 'Browser ini tidak bisa memutar suara.',
  },
};

const RATE = 22050;
const MAX_MS = 600_000;

export default function MorseCode({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [dir, setDir] = useState<'enc' | 'dec'>('enc');
  const [input, setInput] = useState('SOS');
  const [wpm, setWpm] = useState(15);
  const [spacing, setSpacing] = useState(15);
  const [hz, setHz] = useState(600);
  const [light, setLight] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [lit, setLit] = useState(false);
  const [error, setError] = useState('');
  const stopRef = useRef<() => void>(() => {});

  const enc = useMemo(() => encodeMorse(input), [input]);
  const dec = useMemo(() => decodeMorse(input), [input]);
  const morse = dir === 'enc' ? enc.morse : encodeMorse(dec.text.replace(/\uFFFD/g, '')).morse;
  const output = dir === 'enc' ? enc.morse : dec.text;
  const ticks = useMemo(() => morseTimeline(morse, { wpm, spacingWpm: Math.min(spacing, wpm) }), [morse, wpm, spacing]);
  const ms = morseDuration(ticks);
  const tooLong = ms > MAX_MS;

  // What is playing no longer matches the settings: stop it.
  useEffect(() => { stopRef.current(); }, [ticks, hz, repeat]);
  useEffect(() => () => stopRef.current(), []);

  const play = async () => {
    setError('');
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) { setError(t.noAudio); return; }
    const ctx = new Ctx();
    let raf = 0;
    const stop = () => { cancelAnimationFrame(raf); void ctx.close().catch(() => {}); stopRef.current = () => {}; setPlaying(false); setLit(false); };
    stopRef.current = stop;
    setPlaying(true);
    await ctx.resume().catch(() => {});
    if (stopRef.current !== stop) return;
    const tail = repeat ? (7 * 1200) / wpm : 0; // a word gap before it starts again
    const samples = renderMorse(ticks, { hz, sampleRate: RATE });
    const buf = ctx.createBuffer(1, samples.length + Math.round((tail / 1000) * RATE), RATE);
    buf.getChannelData(0).set(samples);
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = repeat;
    src.connect(ctx.destination);
    src.onended = stop;
    const t0 = ctx.currentTime;
    src.start();
    const step = () => {
      let at = (ctx.currentTime - t0) * 1000;
      if (repeat) at %= ms + tail;
      let on = false;
      for (const k of ticks) { if (at < k.ms) { on = k.on; break; } at -= k.ms; }
      setLit(on);
      raf = requestAnimationFrame(step);
    };
    step();
  };

  const wav = () => downloadService.download(new Blob([floatToWav(renderMorse(ticks, { hz, sampleRate: RATE }), RATE) as BlobPart], { type: 'audio/wav' }), 'morse-code.wav');
  const swap = () => { setInput(output.replace(/\uFFFD/g, '')); setDir(dir === 'enc' ? 'dec' : 'enc'); };
  const secs = `${(ms / 1000).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: 1 })} s`;
  const slider = (label: string, value: number, set: (n: number) => void, min: number, max: number, step = 1) => (
    <label className="block text-sm">
      <span className="flex justify-between gap-2 font-semibold"><span>{label}</span><span className="tabular-nums">{value}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => set(+e.target.value)} className="w-full accent-accent" />
    </label>
  );

  return (
    <div className="space-y-5">
      <Segmented label={t.dir} value={dir} onChange={setDir} options={[{ value: 'enc', label: t.toMorse }, { value: 'dec', label: t.toText }]} />
      <div className="grid gap-4 lg:grid-cols-2">
        <TextArea label={dir === 'enc' ? t.text : t.morse} aria-label={dir === 'enc' ? t.text : t.morse} value={input} onChange={e => setInput(e.target.value)} placeholder={dir === 'enc' ? t.phText : t.phMorse} monospace={dir === 'dec'} />
        <div className="space-y-2">
          <TextArea label={dir === 'enc' ? t.morse : t.text} aria-label={dir === 'enc' ? t.morse : t.text} value={output} readOnly data-testid="output" className={dir === 'enc' ? 'text-lg' : ''} />
          <div className="flex flex-wrap gap-2">
            <CopyButton value={output} />
            <Button variant="secondary" onClick={swap} disabled={!output}><ArrowDownUp className="h-4 w-4" />{t.swap}</Button>
          </div>
        </div>
      </div>
      {dir === 'enc' && looksLikeMorse(input) && <p className="text-sm font-semibold">{t.isMorse}</p>}
      {dir === 'enc' && enc.skipped.length > 0 && <Alert variant="error">{t.skipped(enc.skipped.join(' '))}</Alert>}
      {dir === 'dec' && dec.unknown.length > 0 && <Alert variant="error">{t.unknown(dec.unknown.slice(0, 10).join('   '))}</Alert>}

      <section className="space-y-4 border-2 border-border p-4">
        <div className="grid gap-4 sm:grid-cols-3">
          {slider(t.wpm, wpm, setWpm, 5, 40)}
          {slider(t.spacing, Math.min(spacing, wpm), setSpacing, 3, wpm)}
          {slider(t.hz, hz, setHz, 300, 1000, 50)}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={repeat} onChange={e => setRepeat(e.target.checked)} className="h-4 w-4 accent-accent" />{t.repeat}</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={light} onChange={e => setLight(e.target.checked)} className="h-4 w-4 accent-accent" />{t.light}</label>
        </div>
        {light && (
          <>
            <p className="text-xs font-semibold">{t.warn}</p>
            <div data-testid="light" data-on={lit} className={`h-40 border-2 border-border ${lit ? 'bg-white' : 'bg-black'}`} />
          </>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {playing
            ? <Button onClick={() => stopRef.current()}><Square className="h-4 w-4" />{t.stop}</Button>
            : <Button onClick={() => void play()} disabled={!ticks.length || tooLong}><Play className="h-4 w-4" />{t.play}</Button>}
          <Button variant="secondary" onClick={wav} disabled={!ticks.length || tooLong}><Download className="h-4 w-4" />{t.wav}</Button>
          {ticks.length > 0 && <span data-testid="length" className="text-sm text-muted-foreground">{t.length(secs)}</span>}
        </div>
        {tooLong && <Alert variant="error">{t.tooLong}</Alert>}
        {error && <Alert variant="error">{error}</Alert>}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-black uppercase tracking-wide">{t.table}</h2>
        <ul data-testid="chart" className="grid grid-cols-3 gap-1 text-sm sm:grid-cols-5 lg:grid-cols-8">
          {Object.entries(MORSE).sort(([x], [y]) => Number(/\d/.test(x)) - Number(/\d/.test(y)) || 0).map(([ch, code]) => (
            <li key={ch} className="flex items-center justify-between gap-2 border border-border bg-muted px-2 py-1"><b>{ch}{NON_ITU.has(ch) && '*'}</b><span className="font-mono">{code}</span></li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">{t.note}</p>
      </section>
    </div>
  );
}
