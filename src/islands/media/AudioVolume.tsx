import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { runFFmpeg } from '@/tools/media/encode.lib';
import { MediaInputError } from '@/tools/media/run-media.lib';
import {
  BOOST_MAX_DB, CEILING_DB, GainLimiter, MIME, dbToGain, ffmpegVolumeArgs, mbVolume, measureLoudness, planGain, volumeName, volumeTarget,
  type AudioExt, type VolumeOptions,
} from '@/tools/media/loudness.lib';
import { AUDIO_ACCEPT, JobButtons, MediaJobOutput, VIDEO_ACCEPT, extOf, useMediaJob, useObjectUrl } from './media-job';
import { useLiveFx } from './live-fx';
import type { Lang } from '@/i18n/config';

type Target = -14 | -16 | -23;
const TARGETS: Target[] = [-14, -16, -23];
const SOURCES: Record<Target, string> = {
  [-14]: 'https://support.spotify.com/artists/article/loudness-normalization/',
  [-16]: 'https://podcasters.apple.com/support/audio-requirements',
  [-23]: 'https://tech.ebu.ch/loudness',
};

const TR: Record<Lang, {
  intro: string; drop: string; mode: string; boost: string; normalize: string; boostHelp: string; normHelp: string; by: string; target: string; targets: Record<Target, string>; source: string;
  measuring: string; now: string; after: string; peak: string; silent: string; limited: string; format: string; keepsVideo: string; run: string; working: string; failed: string; another: string;
  preview: string; previewHint: string; noAudio: string; unknown: string;
}> = {
  en: {
    intro: 'Make a quiet recording louder, or bring songs and episodes to the same loudness, without crackling. Works with audio files and with the sound of a video. Everything happens in your browser — nothing is uploaded.',
    drop: 'Drop an audio or video file, or click to choose', mode: 'What to do', boost: 'Make louder', normalize: 'Normalize',
    boostHelp: 'Turns the volume up (or down) by a fixed amount.', normHelp: 'Measures the whole file and brings it to a standard loudness.',
    by: 'Change', target: 'Target loudness', targets: { [-14]: '−14 LUFS · music (Spotify)', [-16]: '−16 LUFS · podcasts (Apple)', [-23]: '−23 LUFS · television (EBU R 128)' }, source: 'Source for this level (checked December 2026)',
    measuring: 'Measuring the loudness…', now: 'Now', after: 'After', peak: 'peak', silent: 'This file is silent; there is nothing to turn up.',
    limited: 'The loudest moments will be held back by the limiter so they don’t crackle. A very large boost makes them sound flatter.',
    format: 'Save as', keepsVideo: 'The picture is copied as it is; only the sound is encoded again.', run: 'Save the result', working: 'Processing the sound…', failed: 'Could not process this file.', another: 'Choose another file',
    preview: 'Preview', previewHint: 'Press play to hear the result before saving.', noAudio: 'This file has no sound.', unknown: 'This browser can’t measure this file, but it can still be processed.',
  },
  id: {
    intro: 'Keraskan rekaman yang terlalu pelan, atau samakan volume lagu dan episode, tanpa suara pecah. Bisa untuk file audio maupun suara video. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    drop: 'Letakkan file audio atau video, atau klik untuk memilih', mode: 'Mau diapakan', boost: 'Perbesar volume', normalize: 'Normalisasi',
    boostHelp: 'Menaikkan (atau menurunkan) volume sebesar angka tertentu.', normHelp: 'Mengukur seluruh file lalu membawanya ke tingkat volume standar.',
    by: 'Perubahan', target: 'Target volume', targets: { [-14]: '−14 LUFS · musik (Spotify)', [-16]: '−16 LUFS · podcast (Apple)', [-23]: '−23 LUFS · televisi (EBU R 128)' }, source: 'Sumber angka ini (dicek Desember 2026)',
    measuring: 'Mengukur volume…', now: 'Sekarang', after: 'Nanti', peak: 'puncak', silent: 'File ini hening; tidak ada yang bisa dikeraskan.',
    limited: 'Bagian terkeras akan ditahan limiter agar tidak pecah. Kenaikan yang sangat besar membuatnya terdengar lebih datar.',
    format: 'Simpan sebagai', keepsVideo: 'Gambar disalin apa adanya; hanya suaranya yang di-encode ulang.', run: 'Simpan hasilnya', working: 'Memproses suara…', failed: 'File ini tidak bisa diproses.', another: 'Pilih file lain',
    preview: 'Pratinjau', previewHint: 'Tekan putar untuk mendengar hasilnya sebelum disimpan.', noAudio: 'File ini tidak punya suara.', unknown: 'Browser ini tidak bisa mengukur file ini, tetapi filenya tetap bisa diproses.',
  },
};

type Info = Awaited<ReturnType<typeof measureLoudness>>;
const VIDEO_EXTS = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi', 'wmv', 'flv', 'ts', 'mts', 'mpg', 'mpeg', '3gp'];

export default function AudioVolume({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [state, setState] = useState<'measuring' | 'ready' | 'unknown' | 'no-audio'>('measuring');
  const [mode, setMode] = useState<VolumeOptions['mode']>('boost');
  const [boostDb, setBoostDb] = useState(6);
  const [targetLufs, setTargetLufs] = useState<Target>(-14);
  const [ext, setExt] = useState<AudioExt>('mp3');
  const url = useObjectUrl(file);
  const mediaRef = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const job = useMediaJob(lang, t.failed);
  const { clear } = job;
  useEffect(() => { clear(); }, [file, mode, boostDb, targetLufs, ext, clear]);
  useEffect(() => {
    if (!file) return;
    const ctrl = new AbortController();
    setInfo(null); setState('measuring');
    measureLoudness(file, undefined, ctrl.signal).then(
      i => { if (!ctrl.signal.aborted) { setInfo(i); setState('ready'); } },
      e => { if (!ctrl.signal.aborted) setState(e instanceof MediaInputError ? 'no-audio' : 'unknown'); },
    );
    return () => ctrl.abort();
  }, [file]);

  const options = useMemo<VolumeOptions>(() => ({ mode, boostDb, targetLufs }), [mode, boostDb, targetLufs]);
  const gainDb = info ? planGain(options, info) : mode === 'boost' ? boostDb : 0;
  const silent = !!info && !Number.isFinite(info.peakDb);
  const limited = !!info && info.peakDb + gainDb > CEILING_DB;
  const video = info ? info.video : !!file && (file.type.startsWith('video/') || VIDEO_EXTS.includes(extOf(file)));
  const make = useCallback((rate: number, ch: number) => new GainLimiter(rate, ch, dbToGain(gainDb), dbToGain(CEILING_DB)), [gainDb]);
  const startFx = useLiveFx(mediaRef, make);

  const n1 = (n: number) => (Number.isFinite(n) ? n.toFixed(1).replace('-', '−').replace('.', lang === 'id' ? ',' : '.') : '−∞');
  const signed = (n: number) => `${n > 0 ? '+' : ''}${n1(n)}`;
  const run = () => {
    if (!file) return;
    const target = volumeTarget(extOf(file), video, ext);
    void job.run({
      job: { kind: 'audio-fx', inputExt: extOf(file), needAudio: target.codec === 'pcm-s16' ? 'pcm' : target.codec }, file, name: volumeName(file.name, mode, target.ext),
      fast: async (p, s) => mbVolume(file, info ? gainDb : planGain(options, await measureLoudness(file, undefined, s)), target, video, p, s),
      slow: p => runFFmpeg({ in: file }, ffmpegVolumeArgs(options, target, video), { name: `out.${target.ext}`, mime: MIME[target.ext] }, p),
    });
  };
  const label = 'text-xs font-bold uppercase tracking-wide text-muted-foreground';

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {!file ? (
        <Dropzone multiple={false} accept={`${AUDIO_ACCEPT},${VIDEO_ACCEPT}`} onDrop={f => { if (f[0]) { setFile(f[0]); setInfo(null); setState('measuring'); } }}><p className="text-sm font-bold">{t.drop}</p></Dropzone>
      ) : (
        <>
          <p className="truncate font-mono text-sm">{file.name}</p>
          <fieldset className="space-y-2">
            <legend className={label}>{t.mode}</legend>
            <div className="flex flex-wrap gap-2">
              {(['boost', 'normalize'] as const).map(m => <Button key={m} variant={mode === m ? 'primary' : 'secondary'} aria-pressed={mode === m} onClick={() => setMode(m)}>{t[m]}</Button>)}
            </div>
            <p className="text-sm">{mode === 'boost' ? t.boostHelp : t.normHelp}</p>
          </fieldset>
          {mode === 'boost' ? (
            <label className="block space-y-1 text-sm"><span className="font-semibold">{t.by}: <span data-testid="boost-value">{signed(boostDb)} dB ({Math.round(dbToGain(boostDb) * 100)}%)</span></span>
              <input type="range" min={-20} max={BOOST_MAX_DB} step={1} value={boostDb} aria-label={t.by} onChange={e => setBoostDb(Number(e.target.value))} className="w-full accent-accent" /></label>
          ) : (
            <div className="space-y-1 text-sm">
              <label className="block space-y-1"><span className="font-semibold">{t.target}</span>
                <select value={targetLufs} onChange={e => setTargetLufs(Number(e.target.value) as Target)} className="w-full border-2 border-border bg-muted p-2">
                  {TARGETS.map(v => <option key={v} value={v}>{t.targets[v]}</option>)}
                </select></label>
              <a href={SOURCES[targetLufs]} target="_blank" rel="noopener noreferrer" className="text-xs underline">{t.source}</a>
            </div>
          )}
          {state === 'measuring' && <p className="text-sm text-muted-foreground" role="status">{t.measuring}</p>}
          {state === 'unknown' && <p className="text-sm text-muted-foreground">{t.unknown}</p>}
          {state === 'no-audio' && <Alert variant="error">{t.noAudio}</Alert>}
          {silent && <Alert variant="error">{t.silent}</Alert>}
          {info && !silent && (
            <div className="space-y-1 text-sm">
              <p data-testid="loudness-now"><span className="font-bold">{t.now}:</span> {n1(info.lufs)} LUFS, {t.peak} {n1(info.peakDb)} dB</p>
              <p data-testid="loudness-after"><span className="font-bold">{t.after}:</span> {limited ? '≈ ' : ''}{n1(info.lufs + gainDb)} LUFS ({signed(gainDb)} dB), {t.peak} {n1(Math.min(CEILING_DB, info.peakDb + gainDb))} dB</p>
              {limited && <p className="text-muted-foreground">{t.limited}</p>}
            </div>
          )}
          {info && !silent && url && (
            <div className="space-y-1">
              <p className={label}>{t.preview}</p>
              {info.video
                ? <video ref={mediaRef} src={url} controls playsInline aria-label={t.preview} onPlay={startFx} className="max-h-[40vh] w-full bg-black" />
                : <audio ref={mediaRef} src={url} controls aria-label={t.preview} onPlay={startFx} className="w-full" />}
              <p className="text-xs text-muted-foreground">{t.previewHint}</p>
            </div>
          )}
          {video ? <p className="text-sm text-muted-foreground">{t.keepsVideo}</p> : (
            <fieldset className="space-y-1"><legend className={label}>{t.format}</legend>
              <div className="flex flex-wrap gap-2">
                {(['mp3', 'm4a', 'wav'] as const).map(e => <Button key={e} variant={ext === e ? 'primary' : 'secondary'} aria-pressed={ext === e} onClick={() => setExt(e)}>{e.toUpperCase()}</Button>)}
              </div></fieldset>
          )}
          <JobButtons job={job} lang={lang} onRun={run} disabled={state === 'measuring' || state === 'no-audio' || silent} icon={<Volume2 className="h-4 w-4" />} label={t.run}>
            {!job.busy && <Button variant="ghost" onClick={() => setFile(null)}>{t.another}</Button>}
          </JobButtons>
          <MediaJobOutput job={job} lang={lang} working={t.working} kind={video ? 'video' : 'audio'} />
        </>
      )}
    </div>
  );
}
