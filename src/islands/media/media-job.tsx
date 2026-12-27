// What the video/audio editing tools share: running a job on the fast engine
// with ffmpeg as the fallback, and showing progress, errors and the result.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { downloadService } from '@/services/download';
import { runWithFallback, MediaInputError, type SlowReason } from '@/tools/media/run-media.lib';
import type { EncodeProgress } from '@/tools/media/encode.lib';
import type { Engine, MediaJob } from '@/tools/media/engine.lib';
import { mediaErrorText, slowReasonText } from '@/tools/media/media-messages.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, { cancel: string; download: string; fast: string; slow: string; reason: string; noVideo: string; noAudio: string; result: string }> = {
  en: {
    cancel: 'Cancel', download: 'Download', fast: 'Fast mode (hardware)', slow: 'Compatibility mode — slower in this browser', reason: 'Reason',
    noVideo: 'This file has no video track.', noAudio: 'This file has no sound.', result: 'Result',
  },
  id: {
    cancel: 'Batal', download: 'Unduh', fast: 'Mode cepat (perangkat keras)', slow: 'Mode kompatibilitas — lebih lambat di browser ini', reason: 'Alasan',
    noVideo: 'File ini tidak punya gambar video.', noAudio: 'File ini tidak punya suara.', result: 'Hasil',
  },
};

export const extOf = (f: File) => (f.name.split('.').pop() || '').toLowerCase();
export const VIDEO_ACCEPT = 'video/*,.mkv,.mov,.ts,.mts,.avi';
export const AUDIO_ACCEPT = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac';
/** Text field look shared by these tools. */
export const FIELD = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm';

export interface JobResult { blob: Blob; name: string; url: string }
interface JobSpec {
  job: MediaJob;
  file: File;
  name: string;
  fast: (onProgress: EncodeProgress, signal: AbortSignal) => Promise<Blob>;
  slow: (onProgress: EncodeProgress) => Promise<Blob>;
}

/** `explain` turns a tool's own errors into a message (null = not one of them). */
export function useMediaJob(lang: Lang, failed: string, explain?: (e: unknown) => string | null) {
  const t = TR[lang] ?? TR.en;
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [slowWhy, setSlowWhy] = useState<SlowReason | null>(null);
  const [result, setResult] = useState<JobResult | null>(null);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  /** Forget the last result (the settings changed). */
  const clear = useCallback(() => { setResult(null); setEngine(null); setError(''); }, []);
  const cancel = useCallback(() => abortRef.current?.abort(), []);

  const run = async (spec: JobSpec) => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    clear(); setBusy(true); setPercent(0);
    const onProgress = (p: number) => setPercent(Math.max(0, Math.min(100, Math.round(p * 100))));
    try {
      const r = await runWithFallback(spec.job, signal => spec.fast(onProgress, signal), () => spec.slow(onProgress), ctrl.signal, { inputBytes: spec.file.size });
      setEngine(r.engine); setSlowWhy(r.slowReason);
      setResult({ blob: r.value, name: spec.name, url: URL.createObjectURL(r.value) });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      const own = explain?.(e);
      if (own) setError(own);
      else if (e instanceof MediaInputError) setError(e.message === 'no-video' ? t.noVideo : e.message === 'no-audio' ? t.noAudio : failed);
      else setError(mediaErrorText(e, lang) ?? failed);
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };
  return { busy, percent, engine, slowWhy, result, error, setError, run, cancel, clear };
}

/** Progress, error, then the finished file with a player and Download. */
export function MediaJobOutput({ job, lang, working, kind }: { job: ReturnType<typeof useMediaJob>; lang: Lang; working: string; kind: 'video' | 'audio' }) {
  const t = TR[lang] ?? TR.en;
  const { busy, percent, engine, slowWhy, result, error } = job;
  return (
    <>
      {busy && <ProgressBar percent={percent} label={working} />}
      {error && <Alert variant="error">{error}</Alert>}
      {result && (
        <div className="space-y-2" data-testid="job-result">
          {engine && <p data-testid="engine-line" className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{engine === 'mediabunny' ? t.fast : t.slow}</p>}
          {engine === 'ffmpeg' && slowWhy && <p data-testid="slow-reason" className="text-xs text-muted-foreground">{t.reason}: {slowReasonText(slowWhy, lang)}</p>}
          {kind === 'video'
            ? <video controls playsInline src={result.url} aria-label={t.result} className="max-h-[60vh] w-full bg-black" />
            : <audio controls src={result.url} aria-label={t.result} className="w-full" />}
          <Button onClick={() => downloadService.download(result.blob, result.name)}><Download className="h-4 w-4" />{t.download}</Button>
        </div>
      )}
    </>
  );
}

/** The run button with Cancel beside it while a job runs. */
export function JobButtons({ job, lang, disabled, onRun, icon, label, children }: {
  job: ReturnType<typeof useMediaJob>; lang: Lang; disabled?: boolean; onRun: () => void; icon: ReactNode; label: string; children?: ReactNode;
}) {
  const t = TR[lang] ?? TR.en;
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={onRun} disabled={job.busy || disabled}>{icon}{label}</Button>
      {job.busy && <Button variant="ghost" onClick={job.cancel}>{t.cancel}</Button>}
      {children}
    </div>
  );
}

/** An object URL for a file, revoked when the file changes. */
export function useObjectUrl(file: Blob | null): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) { setUrl(''); return; }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}

/** A button that opens the file picker and hands back the file. */
export function PickFileButton({ label, accept, onFile, icon }: { label: string; accept: string; onFile: (f: File) => void; icon?: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant="secondary" onClick={() => ref.current?.click()}>{icon}{label}</Button>
      <input ref={ref} type="file" accept={accept} aria-label={label} className="hidden"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </>
  );
}
