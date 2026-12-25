import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Combine, Download, GripVertical, X } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { downloadService } from '@/services/download';
import { runWithFallback, type SlowReason } from '@/tools/media/run-media.lib';
import { runFFmpeg } from '@/tools/media/encode.lib';
import { MB_READABLE_EXTS, type Engine } from '@/tools/media/engine.lib';
import { humanDuration } from '@/tools/media/media-info.lib';
import { slowReasonText, mediaErrorText } from '@/tools/media/media-messages.lib';
import {
  AUDIO_MIME, ffmpegAudioMergeArgs, mbMergeAudio, mergeMp3Copy, mergedDuration, mp3CopyCompatible, outputName, readTrackInfo,
  type AudioOutExt, type JoinKind, type Mp3Info,
} from '@/tools/media/audio-merge.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; addMore: string; up: string; down: string; remove: string; drag: string; join: string; working: string; cancel: string;
  download: string; failed: string; unreadable: (n: string) => string; needTwo: string; lossless: string; reencode: string;
  fastMode: string; slowMode: string; clear: string; total: string; between: string; joins: Record<JoinKind, string>; seconds: string;
  format: string; bitrate: string; result: string;
}> = {
  en: {
    intro: 'Join songs, voice notes or recordings into one audio file, in the order you choose, with an optional gap or crossfade. MP3s with the same settings are joined instantly without re-encoding. Everything happens in your browser — nothing is uploaded.',
    drop: 'Drop two or more audio files (MP3, M4A, WAV, OGG, OPUS, FLAC), or click to choose', addMore: 'Add more audio files',
    up: 'Move up', down: 'Move down', remove: 'Remove', drag: 'Drag to reorder',
    join: 'Merge audio', working: 'Merging…', cancel: 'Cancel', download: 'Download', failed: 'Could not merge these files.',
    unreadable: n => `“${n}” can’t be read as audio here.`, needTwo: 'Add at least two audio files.',
    lossless: 'Same MP3 settings — joined without re-encoding (no quality loss).',
    reencode: 'The files will be decoded and encoded again into one file.',
    fastMode: 'Fast mode (hardware)', slowMode: 'Compatibility mode — slower in this browser', clear: 'Start over',
    total: 'Total length', between: 'Between tracks', joins: { none: 'Back to back', gap: 'Silence gap', crossfade: 'Crossfade' },
    seconds: 'Seconds', format: 'Format', bitrate: 'Bitrate', result: 'Merged audio',
  },
  id: {
    intro: 'Gabungkan lagu, pesan suara, atau rekaman menjadi satu berkas audio, dengan urutan pilihan Anda, plus jeda atau crossfade bila mau. MP3 dengan pengaturan sama digabung instan tanpa encode ulang. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    drop: 'Letakkan dua berkas audio atau lebih (MP3, M4A, WAV, OGG, OPUS, FLAC), atau klik untuk memilih', addMore: 'Tambah berkas audio',
    up: 'Naikkan', down: 'Turunkan', remove: 'Hapus', drag: 'Seret untuk mengatur urutan',
    join: 'Gabungkan audio', working: 'Menggabungkan…', cancel: 'Batal', download: 'Unduh', failed: 'Berkas-berkas ini tidak bisa digabung.',
    unreadable: n => `“${n}” tidak bisa dibaca sebagai audio di sini.`, needTwo: 'Tambahkan minimal dua berkas audio.',
    lossless: 'Pengaturan MP3 sama — digabung tanpa encode ulang (kualitas tidak turun).',
    reencode: 'Berkas akan di-decode lalu di-encode ulang menjadi satu berkas.',
    fastMode: 'Mode cepat (perangkat keras)', slowMode: 'Mode kompatibilitas — lebih lambat di browser ini', clear: 'Mulai lagi',
    total: 'Durasi total', between: 'Di antara lagu', joins: { none: 'Langsung bersambung', gap: 'Jeda hening', crossfade: 'Crossfade' },
    seconds: 'Detik', format: 'Format', bitrate: 'Bitrate', result: 'Audio gabungan',
  },
};

interface Track { id: number; file: File; durationSec: number; mp3: Mp3Info | null }
let nextId = 1;
const BITRATES = [128, 192, 256, 320];
const extOf = (f: File) => (f.name.split('.').pop() || '').toLowerCase();

export default function AudioMerge({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [tracks, setTracks] = useState<Track[]>([]);
  const [joinKind, setJoinKind] = useState<JoinKind>('none');
  const [joinSec, setJoinSec] = useState(2);
  const [ext, setExt] = useState<AudioOutExt>('mp3');
  const [kbps, setKbps] = useState(192);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [percent, setPercent] = useState(0);
  const [engine, setEngine] = useState<Engine | 'copy' | null>(null);
  const [slowWhy, setSlowWhy] = useState<SlowReason | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string; url: string } | null>(null);
  const [error, setError] = useState('');
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    setResult(prev => { if (prev) URL.revokeObjectURL(prev.url); return null; });
    setEngine(null);
  }, [tracks, joinKind, joinSec, ext, kbps]);

  const add = async (files: File[]) => {
    setReading(true); setError('');
    const added: Track[] = [];
    for (const file of files) {
      try {
        added.push({ id: nextId++, file, ...(await readTrackInfo(file)) });
      } catch {
        setError(t.unreadable(file.name));
      }
    }
    setTracks(c => [...c, ...added]);
    setReading(false);
  };

  const moveTo = (from: number, to: number) => setTracks(c => {
    if (to < 0 || to >= c.length || from === to) return c;
    const next = [...c];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    return next;
  });

  const join = { kind: joinKind, seconds: joinKind === 'none' ? 0 : Math.max(0, joinSec) };
  const durations = tracks.map(x => x.durationSec);
  const lossless = ext === 'mp3' && join.kind === 'none' && mp3CopyCompatible(tracks.map(x => x.mp3));

  const run = async () => {
    if (tracks.length < 2) { setError(t.needTwo); return; }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true); setPercent(0); setError(''); setEngine(null);
    const onProgress = (p: number) => setPercent(Math.min(100, Math.round(p * 100)));
    const files = tracks.map(x => x.file);
    const name = outputName(files[0].name, ext);
    try {
      let blob: Blob;
      if (lossless) {
        blob = await mergeMp3Copy(files);
        setEngine('copy');
      } else {
        // A file mediabunny can't open sends the whole job to ffmpeg.
        const odd = files.map(extOf).find(e => !(MB_READABLE_EXTS as readonly string[]).includes(e));
        const out = { ext, kbps };
        const r = await runWithFallback(
          { kind: 'merge', inputExt: odd ?? extOf(files[0]), needAudio: ext === 'mp3' ? 'mp3' : ext === 'wav' ? 'pcm' : 'aac' },
          signal => mbMergeAudio(files, durations, join, out, onProgress, signal),
          () => runFFmpeg(Object.fromEntries(files.map((f, i) => [`in${i}`, f])), ffmpegAudioMergeArgs(durations, join, out), { name: `out.${ext}`, mime: AUDIO_MIME[ext] }, onProgress),
          ctrl.signal,
          { inputBytes: files.reduce((s, f) => s + f.size, 0) },
        );
        blob = r.value;
        setEngine(r.engine); setSlowWhy(r.slowReason);
      }
      setResult({ blob, name, url: URL.createObjectURL(blob) });
    } catch (e) {
      const known = mediaErrorText(e, lang);
      if (known) { setError(known); return; }
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(t.failed);
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Dropzone onDrop={f => void add(f)} multiple accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac">
        <p className="text-sm font-bold">{tracks.length ? t.addMore : t.drop}</p>
      </Dropzone>
      {reading && <p className="text-sm text-muted-foreground">…</p>}
      {tracks.length > 0 && (
        <>
          <ol data-testid="track-list" className="space-y-2">
            {tracks.map((c, i) => (
              <li
                key={c.id}
                draggable={!busy}
                onDragStart={() => setDragFrom(i)}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); if (dragFrom !== null) moveTo(dragFrom, i); setDragFrom(null); }}
                className={`flex items-center gap-2 border-2 px-2 py-2 text-sm ${dragFrom === i ? 'border-primary' : 'border-border'}`}
              >
                <GripVertical className="h-4 w-4 cursor-grab text-muted-foreground" aria-label={t.drag} />
                <span className="font-black tabular-nums">{i + 1}.</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono">{c.file.name}</span>
                  <span className="block text-xs text-muted-foreground">{humanDuration(c.durationSec)}{c.mp3 ? ` · MP3 ${c.mp3.sampleRate / 1000} kHz` : ''}</span>
                </span>
                <span className="flex shrink-0">
                <Button variant="ghost" className="px-2" aria-label={`${t.up}: ${c.file.name}`} disabled={i === 0 || busy} onClick={() => moveTo(i, i - 1)}><ArrowUp className="h-4 w-4" /></Button>
                <Button variant="ghost" className="px-2" aria-label={`${t.down}: ${c.file.name}`} disabled={i === tracks.length - 1 || busy} onClick={() => moveTo(i, i + 1)}><ArrowDown className="h-4 w-4" /></Button>
                <Button variant="ghost" className="px-2" aria-label={`${t.remove}: ${c.file.name}`} disabled={busy} onClick={() => setTracks(x => x.filter(y => y.id !== c.id))}><X className="h-4 w-4" /></Button>
                </span>
              </li>
            ))}
          </ol>
          <p data-testid="total-duration" className="text-sm"><span className="font-bold">{t.total}:</span> {humanDuration(mergedDuration(durations, join))}</p>
        </>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <fieldset className="space-y-1">
          <legend className="text-xs font-bold">{t.between}</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(t.joins) as JoinKind[]).map(k => (
              <Button key={k} variant={joinKind === k ? 'primary' : 'secondary'} aria-pressed={joinKind === k} onClick={() => setJoinKind(k)}>{t.joins[k]}</Button>
            ))}
          </div>
          {joinKind !== 'none' && (
            <label className="flex items-center gap-2 text-sm">
              {t.seconds}
              <input type="number" min={0} max={30} step={0.5} value={joinSec} onChange={e => setJoinSec(Number(e.target.value) || 0)} className="w-20 border-2 border-border bg-background px-2 py-1" />
            </label>
          )}
        </fieldset>
        <fieldset className="space-y-1">
          <legend className="text-xs font-bold">{t.format}</legend>
          <div className="flex flex-wrap gap-2">
            {(['mp3', 'm4a', 'wav'] as AudioOutExt[]).map(e => (
              <Button key={e} variant={ext === e ? 'primary' : 'secondary'} aria-pressed={ext === e} onClick={() => setExt(e)}>{e.toUpperCase()}</Button>
            ))}
          </div>
          {ext !== 'wav' && !lossless && (
            <label className="flex items-center gap-2 text-sm">
              {t.bitrate}
              <select value={kbps} onChange={e => setKbps(Number(e.target.value))} className="border-2 border-border bg-background px-2 py-1">
                {BITRATES.filter(b => ext === 'mp3' || b <= 256).map(b => <option key={b} value={b}>{b} kbps</option>)}
              </select>
            </label>
          )}
        </fieldset>
      </div>

      {tracks.length >= 2 && <p data-testid="merge-mode" className="text-sm">{lossless ? t.lossless : t.reencode}</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void run()} disabled={busy || tracks.length < 2}><Combine className="h-4 w-4" />{t.join}</Button>
        {busy && <Button variant="ghost" onClick={() => abortRef.current?.abort()}>{t.cancel}</Button>}
        {tracks.length > 0 && !busy && <Button variant="ghost" onClick={() => { setTracks([]); setError(''); }}>{t.clear}</Button>}
      </div>
      {busy && <ProgressBar percent={percent} label={t.working} />}
      {error && <Alert variant="error">{error}</Alert>}
      {result && (
        <div className="space-y-2">
          {engine && engine !== 'copy' && <p data-testid="engine-line" className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{engine === 'mediabunny' ? t.fastMode : t.slowMode}</p>}
          {engine === 'ffmpeg' && slowWhy && <p data-testid="slow-reason" className="text-xs text-muted-foreground">{lang === 'id' ? 'Alasan' : 'Reason'}: {slowReasonText(slowWhy, lang)}</p>}
          <audio controls src={result.url} aria-label={t.result} className="w-full" />
          <Button onClick={() => downloadService.download(result.blob, result.name)}><Download className="h-4 w-4" />{t.download}</Button>
        </div>
      )}
    </div>
  );
}
