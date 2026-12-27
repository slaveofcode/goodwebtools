import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Circle, Download, Play, Square, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { downloadService } from '@/services/download';
import { floatToWav } from '@/tools/media/tts-audio.lib';
import { humanDuration } from '@/tools/media/media-info.lib';
import {
  NoteLog, clampBase, keyLabel, keyMidi, keyboardKeys, masterOut, noteName, playNote, renderSong, songSeconds,
  type Naming, type Note, type Sound, type Voice,
} from '@/tools/media/piano.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; keyboard: string; keysHelp: string; touchHelp: string; sound: string; sounds: Record<Sound, string>; names: string; namings: Record<Naming | 'off', string>; octaveDown: string; octaveUp: string; sustain: string;
  now: string; nothing: string; record: string; waiting: string; recording: string; stop: string; play: string; notes: string; save: string; saving: string; clear: string; full: string; noAudio: string; saveFailed: string;
}> = {
  en: {
    intro: 'Play with your fingers, a mouse or the computer keyboard, several notes at once. Record what you play, listen back and save it. The sound is made on your device — nothing is uploaded.',
    keyboard: 'Piano keyboard', keysHelp: 'Computer keyboard: Z to M is the lower octave, Q to P the upper one, with the black keys on the row above. Hold the space bar for sustain.', touchHelp: 'Slide across the keys for a glissando.',
    sound: 'Sound', sounds: { piano: 'Piano', electric: 'Electric', organ: 'Organ' }, names: 'Note names', namings: { letters: 'C D E', solfege: 'Do Re Mi', off: 'Off' },
    octaveDown: 'Octave lower', octaveUp: 'Octave higher', sustain: 'Sustain', now: 'Playing', nothing: 'Press a key', record: 'Record', waiting: 'Recording starts with your first note.', recording: 'Recording…', stop: 'Stop', play: 'Play recording',
    notes: 'Notes', save: 'Save WAV', saving: 'Saving…', clear: 'Delete recording', full: 'The recording stopped at 10 minutes.', noAudio: 'This browser can’t make sound here.', saveFailed: 'Could not save the recording. Try a shorter one.',
  },
  id: {
    intro: 'Mainkan dengan jari, mouse, atau keyboard komputer, beberapa nada sekaligus. Rekam permainan Anda, dengarkan ulang, lalu simpan. Suaranya dibuat di perangkat Anda — tidak ada yang diunggah.',
    keyboard: 'Tuts piano', keysHelp: 'Keyboard komputer: Z sampai M untuk oktaf bawah, Q sampai P untuk oktaf atas, tuts hitam di baris atasnya. Tahan spasi untuk sustain.', touchHelp: 'Geser jari melintasi tuts untuk glissando.',
    sound: 'Suara', sounds: { piano: 'Piano', electric: 'Elektrik', organ: 'Organ' }, names: 'Nama nada', namings: { letters: 'C D E', solfege: 'Do Re Mi', off: 'Mati' },
    octaveDown: 'Turun satu oktaf', octaveUp: 'Naik satu oktaf', sustain: 'Sustain', now: 'Berbunyi', nothing: 'Tekan salah satu tuts', record: 'Rekam', waiting: 'Rekaman dimulai dari nada pertama Anda.', recording: 'Merekam…', stop: 'Berhenti', play: 'Putar rekaman',
    notes: 'Jumlah nada', save: 'Simpan WAV', saving: 'Menyimpan…', clear: 'Hapus rekaman', full: 'Rekaman berhenti di menit ke-10.', noAudio: 'Browser ini tidak bisa mengeluarkan suara di sini.', saveFailed: 'Rekaman tidak bisa disimpan. Coba yang lebih pendek.',
  },
};
const MAX_REC_SEC = 600;

export default function OnlinePiano({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [octaves, setOctaves] = useState(1);
  const [base, setBase] = useState(4);
  const [sound, setSound] = useState<Sound>('piano');
  const [naming, setNaming] = useState<Naming | 'off'>('letters');
  const [sustain, setSustain] = useState(false);
  const [lit, setLit] = useState<ReadonlySet<number>>(new Set());
  const [replayLit, setReplayLit] = useState<ReadonlySet<number>>(new Set());
  const [rec, setRec] = useState<'off' | 'armed' | 'on'>('off');
  const [song, setSong] = useState<Note[]>([]);
  const [playing, setPlaying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const audio = useRef<{ ctx: AudioContext; out: AudioNode } | null>(null);
  /** What holds each note down: a finger, the mouse or a computer key. */
  const holds = useRef(new Map<string, number>());
  const voices = useRef(new Map<number, Voice>());
  const pedal = useRef(false);
  const soundRef = useRef(sound); soundRef.current = sound;
  const log = useRef<NoteLog | null>(null);
  const recTimer = useRef<ReturnType<typeof setTimeout>>();
  const replay = useRef<{ timer: ReturnType<typeof setInterval>; voices: Voice[] } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const getAudio = useCallback(() => {
    if (!audio.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) { setError(t.noAudio); return null; }
      const ctx = new Ctx({ latencyHint: 'interactive' });
      audio.current = { ctx, out: masterOut(ctx) };
    }
    if (audio.current.ctx.state !== 'running') void audio.current.ctx.resume();
    return audio.current;
  }, [t.noAudio]);

  const silence = useCallback((midi: number) => {
    const v = voices.current.get(midi), ctx = audio.current?.ctx;
    if (!v || !ctx) return;
    v.release(ctx.currentTime);
    voices.current.delete(midi);
    log.current?.off(midi, performance.now() / 1000);
  }, []);
  const show = useCallback(() => setLit(new Set(holds.current.values())), []);
  const lift = useCallback((source: string) => {
    const midi = holds.current.get(source);
    if (midi === undefined) return;
    holds.current.delete(source);
    if (!pedal.current && ![...holds.current.values()].includes(midi)) silence(midi);
    show();
  }, [show, silence]);
  const stopRec = useCallback(() => {
    clearTimeout(recTimer.current);
    if (log.current) setSong(log.current.finish(performance.now() / 1000));
    log.current = null;
    setRec('off');
  }, []);
  const press = useCallback((source: string, midi: number) => {
    if (holds.current.get(source) === midi) return;
    lift(source);
    const a = getAudio();
    if (!a) return;
    silence(midi);
    holds.current.set(source, midi);
    const voice = playNote(a.ctx, a.out, midi, soundRef.current, a.ctx.currentTime, () => { if (voices.current.get(midi) === voice) voices.current.delete(midi); });
    voices.current.set(midi, voice);
    if (log.current) {
      log.current.on(midi, performance.now() / 1000);
      setRec(r => {
        if (r !== 'armed') return r;
        clearTimeout(recTimer.current);
        recTimer.current = setTimeout(() => { stopRec(); setError(t.full); }, MAX_REC_SEC * 1000);
        return 'on';
      });
    }
    show();
  }, [getAudio, lift, show, silence, stopRec, t.full]);
  const setPedal = useCallback((down: boolean) => {
    pedal.current = down;
    setSustain(down);
    if (!down) for (const midi of [...voices.current.keys()]) if (![...holds.current.values()].includes(midi)) silence(midi);
  }, [silence]);
  const liftAll = useCallback(() => { for (const s of [...holds.current.keys()]) lift(s); }, [lift]);

  const stopReplay = useCallback(() => {
    const r = replay.current;
    if (!r) return;
    clearInterval(r.timer);
    const now = audio.current?.ctx.currentTime ?? 0;
    r.voices.forEach(v => v.release(now));
    replay.current = null;
    setPlaying(false); setReplayLit(new Set());
  }, []);
  const startReplay = () => {
    stopReplay();
    const a = getAudio();
    if (!a || !song.length) return;
    const start = a.ctx.currentTime + 0.1, end = songSeconds(song);
    let next = 0;
    const mine: Voice[] = [];
    const tick = () => {
      const at = a.ctx.currentTime - start;
      // Hand notes to the audio clock a little early, so timing doesn't depend on the page.
      while (next < song.length && song[next].at < at + 0.25) {
        const n = song[next++];
        // `mine` is only needed to stop notes that are still sounding.
        const v = playNote(a.ctx, a.out, n.midi, soundRef.current, Math.max(a.ctx.currentTime, start + n.at));
        mine.push({ release: v.release });
        setTimeout(() => v.release(Math.max(a.ctx.currentTime, start + n.at + n.dur)), Math.max(0, (n.at + n.dur - at) * 1000 - 40));
      }
      setReplayLit(p => {
        const on = song.filter(n => n.at <= at && at < n.at + n.dur).map(n => n.midi);
        return on.length === p.size && on.every(m => p.has(m)) ? p : new Set(on);
      });
      if (at > end + 0.2) stopReplay();
    };
    replay.current = { timer: setInterval(tick, 40), voices: mine };
    setPlaying(true);
    tick();
  };
  const toggleRec = () => {
    setError('');
    if (rec !== 'off') { stopRec(); return; }
    stopReplay(); getAudio();
    log.current = new NoteLog();
    setSong([]); setRec('armed');
  };
  const save = async () => {
    setSaving(true); setError('');
    try {
      const wav = floatToWav(await renderSong(song, sound), 44_100);
      await downloadService.download(new Blob([wav.slice().buffer], { type: 'audio/wav' }), 'piano.wav');
    } catch { setError(t.saveFailed); }
    setSaving(false);
  };

  // As many octaves as fit with keys wide enough for a finger.
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    let first = true;
    const fit = () => {
      const n = el.clientWidth >= 860 ? 3 : el.clientWidth >= 560 ? 2 : 1;
      setOctaves(n);
      const start = first && n > 1;
      first = false;
      setBase(b => clampBase(start ? 3 : b, n));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const typing = (e: KeyboardEvent) => !!(e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable], [role="dialog"]');
    const spaceUsed = (e: KeyboardEvent) => { const el = (e.target as HTMLElement | null)?.closest?.('button, a, summary, [role="button"]'); return !!el && !el.hasAttribute('data-midi'); };
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      if (e.code === 'Space') { if (!spaceUsed(e)) { e.preventDefault(); if (!e.repeat) setPedal(true); } return; }
      const midi = keyMidi(e.code, base);
      if (midi === null) return;
      e.preventDefault();
      if (!e.repeat) press(`key:${e.code}`, midi);
    };
    // Always let go, even if the focus or a modifier changed in between.
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') { if (!typing(e) && !spaceUsed(e)) { e.preventDefault(); setPedal(false); } } else lift(`key:${e.code}`);
    };
    const away = () => { liftAll(); setPedal(false); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', away);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', away); };
  }, [base, lift, liftAll, press, setPedal]);
  useEffect(() => () => {
    clearTimeout(recTimer.current);
    if (replay.current) clearInterval(replay.current.timer);
    void audio.current?.ctx.close().catch(() => {});
    audio.current = null;
  }, []);

  const keys = useMemo(() => keyboardKeys(base, octaves), [base, octaves]);
  const midiAt = (e: ReactPointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-midi]');
    return el && boardRef.current?.contains(el) ? Number(el.dataset.midi) : null;
  };
  const onDown = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    const midi = midiAt(e);
    if (midi === null) return;
    try { boardRef.current?.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    press(`ptr:${e.pointerId}`, midi);
  };
  const onMove = (e: ReactPointerEvent) => {
    const source = `ptr:${e.pointerId}`;
    if (!holds.current.has(source)) return;
    const midi = midiAt(e);
    if (midi !== null) press(source, midi);
  };
  const onUp = (e: ReactPointerEvent) => lift(`ptr:${e.pointerId}`);
  const shift = (by: number) => { liftAll(); setBase(b => clampBase(b + by, octaves)); };

  const on = new Set([...lit, ...replayLit]);
  const label = 'text-xs font-bold uppercase tracking-wide text-muted-foreground';
  const choice = <T extends string>(legend: string, values: [T, string][], value: T, set: (v: T) => void) => (
    <fieldset className="space-y-1"><legend className={label}>{legend}</legend>
      <div className="flex flex-wrap gap-2">{values.map(([v, text]) => <Button key={v} variant={v === value ? 'primary' : 'secondary'} className="px-3" aria-pressed={v === value} onClick={() => set(v)}>{text}</Button>)}</div></fieldset>
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-sm font-bold" data-testid="now">{on.size ? `${t.now}: ${[...on].sort((a, b) => a - b).map(m => noteName(m, naming === 'solfege' ? 'solfege' : 'letters')).join(' ')}` : t.nothing}</p>
        <div className="flex items-center gap-2">
          <Button variant="secondary" className="px-3" aria-label={t.octaveDown} disabled={base <= clampBase(0, octaves)} onClick={() => shift(-1)}><ChevronLeft className="h-4 w-4" /></Button>
          <span data-testid="range" className="text-sm font-bold tabular-nums">C{base}–C{base + octaves}</span>
          <Button variant="secondary" className="px-3" aria-label={t.octaveUp} disabled={base >= clampBase(9, octaves)} onClick={() => shift(1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
      <div ref={boardRef} role="group" aria-label={t.keyboard} data-testid="keyboard" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp} onContextMenu={e => e.preventDefault()}
        className="relative h-52 w-full touch-none select-none border-2 border-neutral-900 bg-neutral-900 sm:h-60">
        {keys.map((k, i) => (
          <button key={k.midi} type="button" tabIndex={i ? -1 : 0} data-midi={k.midi} aria-label={noteName(k.midi, 'letters')} data-on={on.has(k.midi) || undefined}
            onClick={e => { if (e.detail === 0) { press('click', k.midi); setTimeout(() => lift('click'), 400); } }}
            style={{ left: `${k.left}%`, width: `${k.width}%` }}
            className={`absolute top-0 flex flex-col items-center justify-end border-neutral-900 pb-2 text-[11px] font-bold leading-tight ${k.black ? 'z-10 h-[62%] border-2' : 'h-full border-x'} ${
              on.has(k.midi) ? 'bg-accent text-accent-foreground' : k.black ? 'bg-neutral-900 text-neutral-300' : 'bg-white text-neutral-900'}`}>
            <span aria-hidden="true" className="hidden font-mono opacity-60 [@media(hover:hover)]:block">{keyLabel(k.midi - 12 * (base + 1))}</span>
            {naming !== 'off' && !k.black && <span aria-hidden="true">{noteName(k.midi, naming)}</span>}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground"><span className="hidden [@media(hover:hover)]:inline">{t.keysHelp} </span>{t.touchHelp}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={sustain ? 'primary' : 'secondary'} aria-pressed={sustain} onClick={() => setPedal(!sustain)}>{t.sustain}</Button>
        <Button variant={rec === 'off' ? 'secondary' : 'primary'} onClick={toggleRec}>{rec === 'off' ? <Circle className="h-4 w-4 fill-red-600 text-red-600" /> : <Square className="h-4 w-4" />}{rec === 'off' ? t.record : t.stop}</Button>
        {song.length > 0 && rec === 'off' && (
          <>
            <Button onClick={playing ? stopReplay : startReplay}>{playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}{playing ? t.stop : t.play}</Button>
            <Button variant="secondary" disabled={saving} onClick={() => void save()}><Download className="h-4 w-4" />{saving ? t.saving : t.save}</Button>
            <Button variant="ghost" className="px-3" aria-label={t.clear} onClick={() => { stopReplay(); setSong([]); }}><Trash2 className="h-4 w-4" /></Button>
          </>
        )}
      </div>
      <div aria-live="polite" className="text-sm">
        {rec === 'armed' && <p>{t.waiting}</p>}
        {rec === 'on' && <p>{t.recording}</p>}
        {song.length > 0 && rec === 'off' && <p data-testid="song">{t.notes}: {song.length} · {humanDuration(songSeconds(song))}</p>}
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      <div className="flex flex-wrap gap-4">
        {choice(t.sound, (['piano', 'electric', 'organ'] as const).map(s => [s, t.sounds[s]]), sound, setSound)}
        {choice(t.names, (['letters', 'solfege', 'off'] as const).map(n => [n, t.namings[n]]), naming, setNaming)}
      </div>
    </div>
  );
}
