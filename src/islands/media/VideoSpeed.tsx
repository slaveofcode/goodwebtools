import { useEffect, useRef, useState } from 'react';
import { Gauge } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { runFFmpeg } from '@/tools/media/encode.lib';
import { humanDuration } from '@/tools/media/media-info.lib';
import { SPEED_MAX, SPEED_MIN, SPEED_PRESETS, clampSpeed, ffmpegSpeedArgs, mbSpeed, speedName } from '@/tools/media/video-speed.lib';
import { JobButtons, MediaJobOutput, VIDEO_ACCEPT, extOf, useMediaJob, useObjectUrl } from './media-job';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; speed: string; pitch: string; pitchHint: string; mute: string; length: string; run: string; working: string;
  failed: string; another: string; preview: string; noPreview: string;
}> = {
  en: {
    intro: 'Speed a video up to 4× or slow it down to 0.25×, and keep voices sounding natural. Press play to preview the speed before you save. Everything happens in your browser — nothing is uploaded.',
    drop: 'Drop a video, or click to choose', speed: 'Speed', pitch: 'Keep the pitch of the sound', pitchHint: 'Off: voices get higher when faster and deeper when slower, like a tape.',
    mute: 'Remove the sound', length: 'New length', run: 'Change speed', working: 'Changing speed…', failed: 'Could not change the speed of this video.',
    another: 'Choose another video', preview: 'Preview', noPreview: 'This browser can’t preview this file type, but it can still be converted.',
  },
  id: {
    intro: 'Percepat video hingga 4× atau perlambat hingga 0,25×, dengan suara yang tetap terdengar wajar. Tekan putar untuk melihat pratinjau kecepatannya sebelum disimpan. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    drop: 'Letakkan video, atau klik untuk memilih', speed: 'Kecepatan', pitch: 'Pertahankan nada suara', pitchHint: 'Mati: suara jadi lebih tinggi saat dipercepat dan lebih berat saat diperlambat, seperti kaset.',
    mute: 'Hapus suaranya', length: 'Durasi baru', run: 'Ubah kecepatan', working: 'Mengubah kecepatan…', failed: 'Kecepatan video ini tidak bisa diubah.',
    another: 'Pilih video lain', preview: 'Pratinjau', noPreview: 'Browser ini tidak bisa menampilkan pratinjau jenis file ini, tetapi videonya tetap bisa diproses.',
  },
};

export default function VideoSpeed({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [noPreview, setNoPreview] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [keepPitch, setKeepPitch] = useState(true);
  const [mute, setMute] = useState(false);
  const url = useObjectUrl(file);
  const videoRef = useRef<HTMLVideoElement>(null);
  const job = useMediaJob(lang, t.failed);
  const { clear } = job;
  const fmt = (n: number) => `${lang === 'id' ? String(n).replace('.', ',') : n}×`;

  useEffect(() => { clear(); }, [file, speed, keepPitch, mute, clear]);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.defaultPlaybackRate = speed;
    v.playbackRate = speed;
    v.preservesPitch = keepPitch;
    v.muted = mute;
  }, [speed, keepPitch, mute, url]);

  const onDrop = (files: File[]) => {
    if (!files[0]) return;
    setFile(files[0]); setDuration(0); setNoPreview(false);
  };

  const run = () => {
    if (!file) return;
    const o = { speed, keepPitch, mute };
    void job.run({
      job: { kind: 'speed', inputExt: extOf(file), needVideo: 'avc', needAudio: mute ? null : 'aac' }, file, name: speedName(file.name, speed),
      fast: (p, s) => mbSpeed(file, o, p, s),
      slow: p => runFFmpeg({ in: file }, ffmpegSpeedArgs(o), { name: 'out.mp4', mime: 'video/mp4' }, p),
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {!file ? (
        <Dropzone onDrop={onDrop} multiple={false} accept={VIDEO_ACCEPT}><p className="text-sm font-bold">{t.drop}</p></Dropzone>
      ) : (
        <>
          {noPreview ? <p className="text-sm text-muted-foreground">{t.noPreview}</p> : url && (
            <video ref={videoRef} src={url} controls playsInline aria-label={t.preview} className="max-h-[50vh] w-full bg-black"
              onLoadedMetadata={e => { const d = e.currentTarget.duration; setDuration(Number.isFinite(d) ? d : 0); e.currentTarget.playbackRate = speed; }}
              onError={() => setNoPreview(true)} />
          )}
          <fieldset className="space-y-3">
            <legend className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.speed}</legend>
            <div className="flex flex-wrap gap-2">
              {SPEED_PRESETS.map(s => (
                <Button key={s} variant={speed === s ? 'primary' : 'secondary'} className="px-3" aria-pressed={speed === s} disabled={job.busy} onClick={() => setSpeed(s)}>{fmt(s)}</Button>
              ))}
            </div>
            <label className="flex items-center gap-3 text-sm">
              <input type="range" min={SPEED_MIN} max={SPEED_MAX} step={0.05} value={speed} disabled={job.busy} aria-label={t.speed}
                onChange={e => setSpeed(clampSpeed(Number(e.target.value)))} className="min-w-0 flex-1 accent-accent" />
              <output data-testid="speed-value" className="w-14 text-right font-bold tabular-nums">{fmt(speed)}</output>
            </label>
          </fieldset>
          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={mute} disabled={job.busy} onChange={e => setMute(e.target.checked)} />{t.mute}</label>
            {!mute && (
              <div>
                <label className="flex items-center gap-2"><input type="checkbox" checked={keepPitch} disabled={job.busy} onChange={e => setKeepPitch(e.target.checked)} />{t.pitch}</label>
                <p className="pl-6 text-xs text-muted-foreground">{t.pitchHint}</p>
              </div>
            )}
          </div>
          {duration > 0 && <p className="text-sm"><span className="font-bold">{t.length}:</span> <span data-testid="new-length" className="tabular-nums">{humanDuration(duration)} → {humanDuration(duration / speed)}</span></p>}
          <JobButtons job={job} lang={lang} onRun={run} icon={<Gauge className="h-4 w-4" />} label={t.run}>
            {!job.busy && <Button variant="ghost" onClick={() => setFile(null)}>{t.another}</Button>}
          </JobButtons>
          <MediaJobOutput job={job} lang={lang} working={t.working} kind="video" />
        </>
      )}
    </div>
  );
}
