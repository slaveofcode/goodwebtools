import { useEffect, useRef, useState } from 'react';
import { Rewind } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { humanDuration } from '@/tools/media/media-info.lib';
import { ffmpegStill } from '@/tools/media/video-overlay.lib';
import { MAX_OUTPUT_SEC, MAX_PART_SEC, MAX_REPEATS, ReverseTooBigError, checkReverse, ffmpegReverse, mbReverse, passes, reverseName, type ReverseMode } from '@/tools/media/video-reverse.lib';
import { JobButtons, MediaJobOutput, VIDEO_ACCEPT, extOf, useMediaJob, useObjectUrl } from './media-job';
import { TimeField } from './OverlayPreview';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; mode: string; modes: Record<ReverseMode, string>; about: Record<ReverseMode, string>; part: string; from: string; to: string; setFrom: string; setTo: string;
  repeats: string; sound: string; length: string; run: string; working: string; failed: string; another: string; preview: string; noPreview: string;
  empty: string; tooLong: string; outTooLong: string; tooBig: string; limit: string;
}> = {
  en: {
    intro: 'Play a clip backwards, or forwards and back again like a Boomerang, and repeat it as often as you like. Everything happens in your browser — nothing is uploaded.',
    drop: 'Drop a video, or click to choose', mode: 'Effect', modes: { reverse: 'Reverse', boomerang: 'Boomerang', loop: 'Loop' },
    about: { reverse: 'The clip plays backwards.', boomerang: 'The clip plays forwards, then backwards.', loop: 'The clip plays forwards again and again.' },
    part: 'Part to use', from: 'From', to: 'To', setFrom: 'Start here', setTo: 'End here', repeats: 'Times', sound: 'Keep the sound (it is reversed with the picture)', length: 'Length of the result',
    run: 'Make video', working: 'Making your video…', failed: 'Could not process this video.', another: 'Choose another video', preview: 'Original video',
    noPreview: 'This browser can’t preview this file type, but it can still be processed. The first 60 seconds are used unless you change the times.',
    empty: 'The end must come after the start.', tooLong: `The part can be at most ${MAX_PART_SEC} seconds, so your device doesn’t run out of memory. Move the start or the end.`,
    outTooLong: `The result would be longer than ${MAX_OUTPUT_SEC / 60} minutes. Use a shorter part or fewer repeats.`,
    tooBig: 'This part is too large to reverse in compatibility mode: every frame has to fit in memory. Choose a shorter part or a smaller video, or open this page in an up-to-date Chrome, Edge or Safari.', limit: `Up to ${MAX_PART_SEC} seconds at a time.`,
  },
  id: {
    intro: 'Putar klip secara mundur, atau maju lalu mundur seperti Boomerang, dan ulangi sebanyak yang Anda mau. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    drop: 'Letakkan video, atau klik untuk memilih', mode: 'Efek', modes: { reverse: 'Mundur', boomerang: 'Boomerang', loop: 'Ulang' },
    about: { reverse: 'Klip diputar mundur.', boomerang: 'Klip diputar maju, lalu mundur.', loop: 'Klip diputar maju berulang-ulang.' },
    part: 'Bagian yang dipakai', from: 'Dari', to: 'Sampai', setFrom: 'Mulai di sini', setTo: 'Akhiri di sini', repeats: 'Berapa kali', sound: 'Pertahankan suara (ikut dibalik bersama gambar)', length: 'Durasi hasil',
    run: 'Buat video', working: 'Membuat video…', failed: 'Video ini tidak bisa diproses.', another: 'Pilih video lain', preview: 'Video asli',
    noPreview: 'Browser ini tidak bisa menampilkan pratinjau jenis file ini, tetapi videonya tetap bisa diproses. Yang dipakai 60 detik pertama kecuali Anda mengubah waktunya.',
    empty: 'Waktu selesai harus setelah waktu mulai.', tooLong: `Bagian yang dipakai paling lama ${MAX_PART_SEC} detik agar memori perangkat Anda tidak habis. Geser awal atau akhirnya.`,
    outTooLong: `Hasilnya akan lebih dari ${MAX_OUTPUT_SEC / 60} menit. Pakai bagian yang lebih pendek atau kurangi pengulangan.`,
    tooBig: 'Bagian ini terlalu besar untuk dibalik di mode kompatibilitas: semua frame harus muat di memori. Pilih bagian yang lebih pendek atau video yang lebih kecil, atau buka halaman ini di Chrome, Edge, atau Safari terbaru.', limit: `Maksimal ${MAX_PART_SEC} detik sekali proses.`,
  },
};

export default function VideoReverse({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<ReverseMode>('reverse');
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(0);
  const [repeats, setRepeats] = useState(1);
  const [sound, setSound] = useState(false);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [duration, setDuration] = useState(0);
  const [noPreview, setNoPreview] = useState(false);
  const url = useObjectUrl(file);
  const videoRef = useRef<HTMLVideoElement>(null);
  const job = useMediaJob(lang, t.failed, e => (e instanceof ReverseTooBigError ? t.tooBig : null));
  const { clear } = job;
  useEffect(() => { clear(); }, [file, mode, from, to, repeats, sound, clear]);

  const ready = to > 0;
  const problem = ready ? checkReverse({ start: from, end: to }, mode, repeats) : null;
  const run = () => {
    if (!file) return;
    const o = { seg: { start: from, end: to }, mode, repeats, sound };
    void job.run({
      job: { kind: 'reverse', inputExt: extOf(file), needVideo: 'avc', needAudio: sound ? 'aac' : null }, file, name: reverseName(file.name, mode),
      fast: (p, s) => mbReverse(file, o, p, s),
      slow: async p => {
        let wh = size;
        if (!wh) { const bmp = await createImageBitmap(await ffmpegStill(file)); wh = { w: bmp.width, h: bmp.height }; bmp.close(); }
        return ffmpegReverse(file, o, wh, p);
      },
    });
  };
  const here = () => Math.round((videoRef.current?.currentTime ?? 0) * 100) / 100;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {!file ? (
        <Dropzone multiple={false} accept={VIDEO_ACCEPT} onDrop={f => { if (!f[0]) return; setFile(f[0]); setFrom(0); setTo(0); setSize(null); setDuration(0); setNoPreview(false); }}>
          <p className="text-sm font-bold">{t.drop}</p>
        </Dropzone>
      ) : (
        <>
          {noPreview ? <p className="text-sm text-muted-foreground">{t.noPreview}</p> : url && (
            <video ref={videoRef} src={url} controls playsInline aria-label={t.preview} className="max-h-[50vh] w-full bg-black"
              onLoadedMetadata={e => {
                const v = e.currentTarget, d = Number.isFinite(v.duration) ? v.duration : 0;
                setDuration(d); setTo(d ? Math.round(Math.min(d, MAX_PART_SEC) * 100) / 100 : MAX_PART_SEC);
                if (v.videoWidth) setSize({ w: v.videoWidth, h: v.videoHeight });
              }}
              onError={() => { setNoPreview(true); setTo(MAX_PART_SEC); }} />
          )}
          <fieldset className="space-y-2">
            <legend className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.mode}</legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(t.modes) as ReverseMode[]).map(m => <Button key={m} variant={mode === m ? 'primary' : 'secondary'} aria-pressed={mode === m} disabled={job.busy} onClick={() => setMode(m)}>{t.modes[m]}</Button>)}
            </div>
            <p className="text-sm">{t.about[mode]}</p>
          </fieldset>
          <fieldset className="space-y-2 text-sm">
            <legend className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.part}</legend>
            <div className="flex flex-wrap items-center gap-2">
              <span>{t.from}</span><TimeField label={t.from} value={from} onChange={n => n !== null && setFrom(n)} className="w-20" />
              <span>{t.to}</span><TimeField label={t.to} value={to} onChange={n => n !== null && setTo(duration ? Math.min(n, Math.ceil(duration * 100) / 100) : n)} className="w-20" />
              {!noPreview && <>
                <Button variant="secondary" className="px-2" onClick={() => setFrom(here())}>{t.setFrom}</Button>
                <Button variant="secondary" className="px-2" onClick={() => setTo(here())}>{t.setTo}</Button>
              </>}
            </div>
            <p className="text-xs text-muted-foreground">{t.limit}</p>
          </fieldset>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2">{t.repeats}
              <select value={repeats} onChange={e => setRepeats(Number(e.target.value))} className="border-2 border-border bg-muted p-2">
                {Array.from({ length: MAX_REPEATS }, (_, i) => <option key={i} value={i + 1}>{i + 1}×</option>)}
              </select></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={sound} onChange={e => setSound(e.target.checked)} />{t.sound}</label>
          </div>
          {problem ? <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400">{problem === 'empty' ? t.empty : problem === 'too-long' ? t.tooLong : t.outTooLong}</p>
            : ready && <p className="text-sm"><span className="font-bold">{t.length}:</span> <span data-testid="result-length" className="tabular-nums">{humanDuration((to - from) * passes(mode, repeats).length)}</span></p>}
          <JobButtons job={job} lang={lang} onRun={run} disabled={!ready || !!problem} icon={<Rewind className="h-4 w-4" />} label={t.run}>
            {!job.busy && <Button variant="ghost" onClick={() => setFile(null)}>{t.another}</Button>}
          </JobButtons>
          <MediaJobOutput job={job} lang={lang} working={t.working} kind="video" />
        </>
      )}
    </div>
  );
}
