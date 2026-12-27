import { useEffect, useMemo, useRef, useState } from 'react';
import { AudioWaveform, Minus, Plus } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { runFFmpeg } from '@/tools/media/encode.lib';
import { MIME, type AudioExt } from '@/tools/media/loudness.lib';
import { humanDuration } from '@/tools/media/media-info.lib';
import { TempoPitch } from '@/tools/media/time-stretch.lib';
import { SPEED_MAX, SPEED_MIN } from '@/tools/media/video-speed.lib';
import { clampSemitones, clampTempo, ffmpegSpeedPitchArgs, mbSpeedPitch, pitchText, speedPitchName } from '@/tools/media/audio-speed-pitch.lib';
import { AUDIO_ACCEPT, JobButtons, MediaJobOutput, VIDEO_ACCEPT, extOf, useMediaJob, useObjectUrl } from './media-job';
import { useLiveFx } from './live-fx';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; speed: string; pitch: string; semis: string; lower: string; higher: string; hint: string; reset: string; length: string; format: string; run: string; working: string;
  failed: string; another: string; preview: string; previewHint: string; noPreview: string;
}> = {
  en: {
    intro: 'Slow a song down to practise, speed up a lecture, or move it to another key. Speed and pitch are separate, and you hear every change while it plays. Everything happens in your browser — nothing is uploaded.',
    drop: 'Drop an audio file (or a video for its sound), or click to choose', speed: 'Speed', pitch: 'Pitch', semis: 'semitones', lower: 'One semitone lower', higher: 'One semitone higher',
    hint: '12 semitones is one octave. 0 keeps the original key.', reset: 'Reset', length: 'New length', format: 'Save as', run: 'Save audio', working: 'Processing the sound…', failed: 'Could not process this file.',
    another: 'Choose another file', preview: 'Preview', previewHint: 'Press play, then move the sliders to hear the change.', noPreview: 'This browser can’t play this file type, but it can still be processed.',
  },
  id: {
    intro: 'Perlambat lagu untuk latihan, percepat rekaman kuliah, atau pindahkan ke nada dasar lain. Kecepatan dan nada diatur terpisah, dan perubahannya langsung terdengar saat diputar. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    drop: 'Letakkan file audio (atau video untuk diambil suaranya), atau klik untuk memilih', speed: 'Kecepatan', pitch: 'Nada', semis: 'semitone', lower: 'Turun satu semitone', higher: 'Naik satu semitone',
    hint: '12 semitone sama dengan satu oktaf. 0 mempertahankan nada aslinya.', reset: 'Atur ulang', length: 'Durasi baru', format: 'Simpan sebagai', run: 'Simpan audio', working: 'Memproses suara…', failed: 'File ini tidak bisa diproses.',
    another: 'Pilih file lain', preview: 'Pratinjau', previewHint: 'Tekan putar, lalu geser slider untuk mendengar perubahannya.', noPreview: 'Browser ini tidak bisa memutar jenis file ini, tetapi filenya tetap bisa diproses.',
  },
};
const PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const KBPS = 192;

export default function AudioSpeedPitch({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [tempo, setTempo] = useState(1);
  const [semitones, setSemitones] = useState(0);
  const [ext, setExt] = useState<AudioExt>('mp3');
  const [duration, setDuration] = useState(0);
  const [noPreview, setNoPreview] = useState(false);
  const url = useObjectUrl(file);
  const audioRef = useRef<HTMLAudioElement>(null);
  const job = useMediaJob(lang, t.failed);
  const { clear } = job;
  useEffect(() => { clear(); }, [file, tempo, semitones, ext, clear]);
  // The player handles the speed (it keeps the pitch by itself); the pitch goes through our own code.
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.preservesPitch = true; a.defaultPlaybackRate = tempo; a.playbackRate = tempo;
  }, [tempo, url]);
  const make = useMemo(() => (semitones ? (rate: number, ch: number) => new TempoPitch(rate, ch, 1, semitones) : null), [semitones]);
  const startFx = useLiveFx(audioRef, make);
  const same = tempo === 1 && semitones === 0;
  const x = (n: number) => `${lang === 'id' ? String(n).replace('.', ',') : n}×`;

  const run = () => {
    if (!file) return;
    const o = { tempo, semitones };
    void job.run({
      job: { kind: 'audio-fx', inputExt: extOf(file), needAudio: ext === 'mp3' ? 'mp3' : ext === 'wav' ? 'pcm' : 'aac' }, file, name: speedPitchName(file.name, o, ext),
      fast: (p, s) => mbSpeedPitch(file, o, ext, KBPS, p, s),
      slow: p => runFFmpeg({ in: file }, ffmpegSpeedPitchArgs(o, ext, KBPS), { name: `out.${ext}`, mime: MIME[ext] }, p),
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {!file ? (
        <Dropzone multiple={false} accept={`${AUDIO_ACCEPT},${VIDEO_ACCEPT}`} onDrop={f => { if (f[0]) { setFile(f[0]); setDuration(0); setNoPreview(false); } }}><p className="text-sm font-bold">{t.drop}</p></Dropzone>
      ) : (
        <>
          <p className="truncate font-mono text-sm">{file.name}</p>
          {noPreview ? <p className="text-sm text-muted-foreground">{t.noPreview}</p> : url && (
            <div className="space-y-1">
              <audio ref={audioRef} src={url} controls aria-label={t.preview} className="w-full" onPlay={startFx} onError={() => setNoPreview(true)}
                onLoadedMetadata={e => { const d = e.currentTarget.duration; setDuration(Number.isFinite(d) ? d : 0); e.currentTarget.playbackRate = tempo; }} />
              <p className="text-xs text-muted-foreground">{t.previewHint}</p>
            </div>
          )}
          <fieldset className="space-y-2 text-sm">
            <legend className="font-semibold">{t.speed}: <span data-testid="tempo-value" className="tabular-nums">{x(tempo)}</span></legend>
            <input type="range" min={SPEED_MIN} max={SPEED_MAX} step={0.01} value={tempo} aria-label={t.speed} onChange={e => setTempo(clampTempo(Number(e.target.value)))} className="w-full accent-accent" />
            <div className="flex flex-wrap gap-2">
              {PRESETS.map(p => <Button key={p} variant={tempo === p ? 'primary' : 'secondary'} className="px-3" aria-pressed={tempo === p} onClick={() => setTempo(p)}>{x(p)}</Button>)}
            </div>
          </fieldset>
          <fieldset className="space-y-2 text-sm">
            <legend className="font-semibold">{t.pitch}: <span data-testid="pitch-value" className="tabular-nums">{pitchText(semitones, lang)}</span> {t.semis}</legend>
            <div className="flex items-center gap-2">
              <Button variant="secondary" className="px-3" aria-label={t.lower} onClick={() => setSemitones(s => clampSemitones(s - 1))}><Minus className="h-4 w-4" /></Button>
              <input type="range" min={-12} max={12} step={0.1} value={semitones} aria-label={t.pitch} onChange={e => setSemitones(clampSemitones(Number(e.target.value)))} className="min-w-0 flex-1 accent-accent" />
              <Button variant="secondary" className="px-3" aria-label={t.higher} onClick={() => setSemitones(s => clampSemitones(s + 1))}><Plus className="h-4 w-4" /></Button>
            </div>
            <p className="text-xs text-muted-foreground">{t.hint}</p>
          </fieldset>
          <fieldset className="space-y-1"><legend className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.format}</legend>
            <div className="flex flex-wrap gap-2">
              {(['mp3', 'm4a', 'wav'] as const).map(e => <Button key={e} variant={ext === e ? 'primary' : 'secondary'} aria-pressed={ext === e} onClick={() => setExt(e)}>{e.toUpperCase()}</Button>)}
            </div></fieldset>
          {duration > 0 && <p className="text-sm"><span className="font-bold">{t.length}:</span> <span data-testid="new-length" className="tabular-nums">{humanDuration(duration / tempo)}</span></p>}
          <JobButtons job={job} lang={lang} onRun={run} disabled={same} icon={<AudioWaveform className="h-4 w-4" />} label={t.run}>
            {!job.busy && <Button variant="ghost" disabled={same} onClick={() => { setTempo(1); setSemitones(0); }}>{t.reset}</Button>}
            {!job.busy && <Button variant="ghost" onClick={() => setFile(null)}>{t.another}</Button>}
          </JobButtons>
          <MediaJobOutput job={job} lang={lang} working={t.working} kind="audio" />
        </>
      )}
    </div>
  );
}
