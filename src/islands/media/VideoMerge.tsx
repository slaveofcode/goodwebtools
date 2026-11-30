import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Combine, Download, X } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { downloadService } from '@/services/download';
import { runWithFallback, type SlowReason } from '@/tools/media/run-media.lib';
import { runFFmpeg } from '@/tools/media/encode.lib';
import { readClipInfo, copyCompatible, mbMergeCopy, mbMergeReencode, ffmpegMergeArgs, type ClipInfo } from '@/tools/media/video-merge.lib';
import { humanDuration } from '@/tools/media/media-info.lib';
import { slowReasonText, mediaErrorText } from '@/tools/media/media-messages.lib';
import type { Engine } from '@/tools/media/engine.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; addMore: string; up: string; down: string; remove: string; join: string; working: string; cancel: string;
  download: string; failed: string; unreadable: (n: string) => string; needTwo: string; lossless: string; reencode: string;
  fastMode: string; slowMode: string; clear: string;
}> = {
  en: {
    intro: 'Join video clips into one, in the order you choose. Clips from the same camera are joined instantly without losing quality; mixed clips are re-encoded to one MP4. Everything happens in your browser — nothing is uploaded.',
    drop: 'Drop two or more videos, or click to choose', addMore: 'Add more videos', up: 'Move up', down: 'Move down', remove: 'Remove',
    join: 'Join videos', working: 'Joining…', cancel: 'Cancel', download: 'Download', failed: 'Could not join these videos.',
    unreadable: n => `“${n}” can’t be read here — convert it to MP4 first with the Video Converter.`, needTwo: 'Add at least two videos.',
    lossless: 'Same format — joined without re-encoding (no quality loss).',
    reencode: 'Different formats or sizes — the clips will be re-encoded to one MP4 the size of the first clip.',
    fastMode: 'Fast mode (hardware)', slowMode: 'Compatibility mode — slower in this browser', clear: 'Start over',
  },
  id: {
    intro: 'Gabungkan klip video menjadi satu, dengan urutan pilihan Anda. Klip dari kamera yang sama digabung instan tanpa turun kualitas; klip campuran di-encode ulang menjadi satu MP4. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    drop: 'Letakkan dua video atau lebih, atau klik untuk memilih', addMore: 'Tambah video', up: 'Naikkan', down: 'Turunkan', remove: 'Hapus',
    join: 'Gabungkan video', working: 'Menggabungkan…', cancel: 'Batal', download: 'Unduh', failed: 'Video-video ini tidak bisa digabung.',
    unreadable: n => `“${n}” tidak bisa dibaca di sini — ubah dulu ke MP4 dengan Video Converter.`, needTwo: 'Tambahkan minimal dua video.',
    lossless: 'Format sama — digabung tanpa encode ulang (kualitas tidak turun).',
    reencode: 'Format atau ukuran berbeda — klip akan di-encode ulang menjadi satu MP4 seukuran klip pertama.',
    fastMode: 'Mode cepat (perangkat keras)', slowMode: 'Mode kompatibilitas — lebih lambat di browser ini', clear: 'Mulai lagi',
  },
};

interface Clip { id: number; file: File; info: ClipInfo }
let nextId = 1;
const baseName = (name: string) => name.replace(/\.[^.]+$/, '') || 'video';
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export default function VideoMerge({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [clips, setClips] = useState<Clip[]>([]);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [percent, setPercent] = useState(0);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [slowWhy, setSlowWhy] = useState<SlowReason | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => { setResult(null); setEngine(null); }, [clips]);

  const add = async (files: File[]) => {
    setReading(true); setError('');
    const added: Clip[] = [];
    for (const file of files) {
      try {
        const info = await readClipInfo(file);
        if (!info.video) throw new Error('no-video');
        added.push({ id: nextId++, file, info });
      } catch {
        setError(t.unreadable(file.name));
      }
    }
    setClips(c => [...c, ...added]);
    setReading(false);
  };

  const move = (i: number, d: -1 | 1) => setClips(c => {
    const next = [...c];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    return next;
  });

  const lossless = copyCompatible(clips.map(c => c.info));

  const run = async () => {
    if (clips.length < 2) { setError(t.needTwo); return; }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true); setPercent(0); setError(''); setResult(null); setEngine(null);
    const onProgress = (p: number) => setPercent(Math.min(100, Math.round(p * 100)));
    const files = clips.map(c => c.file);
    const infos = clips.map(c => c.info);
    const v0 = infos[0].video!;
    const turned = v0.rotation % 180 !== 0;
    const W = even(turned ? v0.height : v0.width), H = even(turned ? v0.width : v0.height);
    const ext = clips[0].file.name.split('.').pop() || 'mp4';
    try {
      const r = await runWithFallback(
        lossless
          ? { kind: 'merge', inputExt: ext }
          : { kind: 'merge', inputExt: ext, needVideo: 'avc', needAudio: infos.some(i => i.audio) ? 'aac' : null },
        signal => (lossless ? mbMergeCopy(files, infos, onProgress, signal) : mbMergeReencode(files, infos, onProgress, signal)),
        async () => ({
          blob: await runFFmpeg(Object.fromEntries(files.map((f, i) => [`in${i}`, f])), ffmpegMergeArgs(infos, W, H), { name: 'out.mp4', mime: 'video/mp4' }, onProgress),
          ext: 'mp4' as const,
        }),
        ctrl.signal,
        { inputBytes: files.reduce((s, f) => s + f.size, 0) },
      );
      setEngine(r.engine); setSlowWhy(r.slowReason);
      setResult({ blob: r.value.blob, name: `${baseName(clips[0].file.name)}-merged.${r.value.ext}` });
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
      <Dropzone onDrop={f => void add(f)} multiple accept="video/*,.mkv,.mov,.ts,.mts,.m4v">
        <p className="text-sm font-bold">{clips.length ? t.addMore : t.drop}</p>
      </Dropzone>
      {reading && <p className="text-sm text-muted-foreground">…</p>}
      {clips.length > 0 && (
        <ol data-testid="clip-list" className="space-y-2">
          {clips.map((c, i) => {
            const v = c.info.video!;
            const turned = v.rotation % 180 !== 0;
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-2 border-2 border-border px-3 py-2 text-sm">
                <span className="font-black tabular-nums">{i + 1}.</span>
                <span className="min-w-0 flex-1 truncate font-mono">{c.file.name}</span>
                <span className="text-xs text-muted-foreground">{humanDuration(c.info.durationSec)} · {turned ? v.height : v.width}×{turned ? v.width : v.height}</span>
                <Button variant="ghost" aria-label={`${t.up}: ${c.file.name}`} disabled={i === 0 || busy} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                <Button variant="ghost" aria-label={`${t.down}: ${c.file.name}`} disabled={i === clips.length - 1 || busy} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                <Button variant="ghost" aria-label={`${t.remove}: ${c.file.name}`} disabled={busy} onClick={() => setClips(x => x.filter(y => y.id !== c.id))}><X className="h-4 w-4" /></Button>
              </li>
            );
          })}
        </ol>
      )}
      {clips.length >= 2 && <p data-testid="merge-mode" className="text-sm">{lossless ? t.lossless : t.reencode}</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void run()} disabled={busy || clips.length < 2}><Combine className="h-4 w-4" />{t.join}</Button>
        {busy && <Button variant="ghost" onClick={() => abortRef.current?.abort()}>{t.cancel}</Button>}
        {clips.length > 0 && !busy && <Button variant="ghost" onClick={() => { setClips([]); setError(''); }}>{t.clear}</Button>}
      </div>
      {busy && <ProgressBar percent={percent} label={t.working} />}
      {error && <Alert variant="error">{error}</Alert>}
      {result && (
        <div className="space-y-2">
          {engine && <p data-testid="engine-line" className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{engine === 'mediabunny' ? t.fastMode : t.slowMode}</p>}
          {engine === 'ffmpeg' && slowWhy && <p data-testid="slow-reason" className="text-xs text-muted-foreground">{lang === 'id' ? 'Alasan' : 'Reason'}: {slowReasonText(slowWhy, lang)}</p>}
          <Button onClick={() => downloadService.download(result.blob, result.name)}><Download className="h-4 w-4" />{t.download}</Button>
        </div>
      )}
    </div>
  );
}
