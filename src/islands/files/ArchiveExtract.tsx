import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { UnkernelToggle } from '@/components/unkernel/UnkernelToggle';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { useUnkernelEnabled } from '@/stores/unkernel.store';
import { UnkernelBootProgress } from '@/components/unkernel/UnkernelBootProgress';
import { checkInputSize, quickSupport, safeName, stderrTail } from '@/services/unkernel/engine.lib';
import type { EngineProgress } from '@/services/unkernel/engine';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import { sevenExtractArgs, needsPassword } from '@/tools/files/sevenzip.lib';
import { downloadService } from '@/services/download';
import { formatBytes } from '@/tools/image/canvas.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  noFiles: string;
  couldNotRead: string;
  couldNotExtract: (name: string) => string;
  dropArchive: string;
  dropHint: string;
  footer: string;
  reading: (name: string) => string;
  archiveWord: string;
  fileCount: (n: number) => string;
  download: string;
  password: string;
  passwordNeeded: string;
  wrongPassword: string;
  unlock: string;
  extracting: string;
}> = {
  en: {
    noFiles: 'No files found in this archive.',
    couldNotRead: 'Could not read this archive. It may be corrupt, password-protected, or an unsupported format.',
    couldNotExtract: (name) => `Could not extract "${name}".`,
    dropArchive: 'Drop an archive or click to browse',
    dropHint: 'Extract RAR, 7z, TAR, GZ, ZIP and more — decoded in your browser',
    footer: "Creating .7z is possible in Zip (beta); creating .rar isn't possible client-side (proprietary format). The first open loads a ~1 MB decoder, then it's cached.",
    reading: (name) => `Reading ${name}…`,
    archiveWord: 'archive',
    fileCount: (n) => `${n} file${n === 1 ? '' : 's'}`,
    download: 'Download',
    password: 'Archive password',
    passwordNeeded: 'This archive is password-protected. Enter the password to open it.',
    wrongPassword: 'Wrong password. Try again.',
    unlock: 'Open archive',
    extracting: 'Extracting in the Linux engine…',
  },
  id: {
    noFiles: 'Tidak ada file yang ditemukan dalam arsip ini.',
    couldNotRead: 'Tidak dapat membaca arsip ini. Mungkin rusak, dilindungi kata sandi, atau format yang tidak didukung.',
    couldNotExtract: (name) => `Tidak dapat mengekstrak "${name}".`,
    dropArchive: 'Letakkan arsip atau klik untuk menjelajah',
    dropHint: 'Ekstrak RAR, 7z, TAR, GZ, ZIP dan lainnya — didekode di browser Anda',
    footer: "Membuat .7z bisa dilakukan di Zip (beta); membuat .rar tidak mungkin di sisi klien (format proprietari). Pembukaan pertama memuat dekoder ~1 MB, lalu di-cache.",
    reading: (name) => `Membaca ${name}…`,
    archiveWord: 'arsip',
    fileCount: (n) => `${n} file`,
    download: 'Unduh',
    password: 'Kata sandi arsip',
    passwordNeeded: 'Arsip ini dilindungi kata sandi. Masukkan kata sandi untuk membukanya.',
    wrongPassword: 'Kata sandi salah. Coba lagi.',
    unlock: 'Buka arsip',
    extracting: 'Mengekstrak di mesin Linux…',
  },
};

interface Entry {
  name: string;
  size: number;
  // libarchive.js CompressedFile — extract() resolves to a browser File.
  file: { extract: () => Promise<File>; name: string; size?: number };
}

let inited = false;

/** Lazily load libarchive.js and point it at the self-hosted worker/WASM. */
async function loadArchive() {
  const { Archive } = await import('libarchive.js');
  if (!inited) {
    Archive.init({ workerUrl: '/libarchive/worker-bundle.js' });
    inited = true;
  }
  return Archive;
}

const ACCEPT =
  '.rar,.7z,.zip,.tar,.gz,.tgz,.bz2,.tbz2,.xz,.txz,.zst,.cab,.iso,.cpio,.ar,.lha';

export default function ArchiveExtract({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [archiveName, setArchiveName] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A password-protected archive waiting for its password (kept in memory only, never stored).
  const [locked, setLocked] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const abort = useRef<AbortController | null>(null);
  // Bumped for every opened archive, so a superseded run can tell its results are stale.
  const gen = useRef(0);
  // The Linux engine (7-Zip) is a fallback only while the global switch is on AND the browser supports it.
  // Read when a file is opened (engineAvailable), so flipping the switch applies to the next archive.
  const [unkernelOn] = useUnkernelEnabled();
  const support = useUnkernelSupport();

  useEffect(() => () => abort.current?.abort(), []);

  /**
   * Whether 7zz may be tried: the switch is on and the cheap local probe passes (the
   * SDK's full check runs when the engine boots).
   */
  const engineAvailable = async () => unkernelOn && (support ?? quickSupport()).ok;

  const visible = (list: Entry[]) =>
    // Hide macOS archive cruft (__MACOSX/, AppleDouble ._ files).
    list.filter(e => !e.name.includes('__MACOSX/') && !(e.name.split('/').pop() || '').startsWith('._'));

  /** Retry in the Linux engine with 7zz. Returns true when the archive was opened or the failure was shown. */
  const openWithSeven = async (file: File, pw?: string) => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    try {
      const tooBig = checkInputSize(file.size, isMobileDevice(), lang);
      if (tooBig) { setError(tooBig); return; }
      const inName = safeName(file.name);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { getEngine } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ signal: ac.signal, onProgress: p => { if (!ac.signal.aborted) setProgress(p); } });
      if (ac.signal.aborted) return;
      setProgress(null);
      const r = await engine.run('7zz', sevenExtractArgs(inName, pw), { files: { [inName]: bytes }, outputDir: 'out', signal: ac.signal });
      if (ac.signal.aborted) return;
      if (r.exitCode !== 0) {
        if (needsPassword(r.stderr)) {
          setLocked(file);
          setError(pw ? t.wrongPassword : t.passwordNeeded);
        } else {
          setLocked(null);
          setError(`${t.couldNotRead} ${stderrTail(r.stderr)}`.trim());
        }
        return;
      }
      const mapped = visible(Object.entries(r.files).map(([name, data]) => ({
        name,
        size: data.length,
        file: { name: name.split('/').pop() || name, size: data.length, extract: async () => new File([data as BlobPart], name.split('/').pop() || name) },
      })).sort((a, b) => a.name.localeCompare(b.name)));
      setLocked(null);
      setPassword('');
      setEntries(mapped);
      setError(mapped.length === 0 ? t.noFiles : '');
    } catch (e) {
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') return;
      setError(t.couldNotRead);
    } finally {
      if (abort.current === ac) { abort.current = null; setProgress(null); }
    }
  };

  const unlock = async () => {
    if (!locked || !password) return;
    setUnlockBusy(true);
    try { await openWithSeven(locked, password); } finally { setUnlockBusy(false); }
  };

  const open = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    // A new archive supersedes any 7zz run still in flight; its results are dropped silently.
    abort.current?.abort();
    const my = ++gen.current;
    const stale = () => my !== gen.current;
    setBusy(true);
    setError('');
    setEntries([]);
    setLocked(null);
    setPassword('');
    setArchiveName(file.name);
    let withEngine = false;
    try {
      withEngine = await engineAvailable();
    } catch { /* support check failed: no Linux engine */ }
    try {
      if (stale()) return;
      const Archive = await loadArchive();
      const archive = await Archive.open(file);
      if (stale()) return;
      // Encrypted entries can't be read by libarchive without a password: hand over to 7zz.
      const encrypted = withEngine && (await archive.hasEncryptedData().catch(() => false));
      if (stale()) return;
      if (encrypted) {
        await openWithSeven(file);
        return;
      }
      const arr = (await archive.getFilesArray()) as { file: Entry['file']; path: string }[];
      if (stale()) return;
      const mapped: Entry[] = visible(arr.map(a => ({
        name: `${a.path ?? ''}${a.file.name}`,
        size: a.file.size ?? 0,
        file: a.file,
      })));
      if (mapped.length === 0 && withEngine) {
        // libarchive found nothing (e.g. a format it can't read): let 7-Zip try.
        await openWithSeven(file);
        return;
      }
      setEntries(mapped);
      if (mapped.length === 0) setError(t.noFiles);
    } catch (e) {
      if (stale()) return;
      if (withEngine) {
        await openWithSeven(file);
      } else {
        setError(
          e instanceof Error && e.message
            ? e.message
            : t.couldNotRead
        );
      }
    } finally {
      if (!stale()) setBusy(false);
    }
  };

  const download = async (entry: Entry) => {
    setError('');
    try {
      const extracted = await entry.file.extract();
      const name = entry.name.split('/').pop() || extracted.name || 'file';
      await downloadService.download(extracted, name);
    } catch {
      setError(t.couldNotExtract(entry.name));
    }
  };

  return (
    <div className="space-y-4">
      <UnkernelToggle lang={lang} toolId="archive-extract" />
      <Dropzone onDrop={open} accept={ACCEPT} multiple={false}>
        <div className="space-y-1">
          <p className="text-lg font-bold">{t.dropArchive}</p>
          <p className="text-sm text-muted-foreground">
            {t.dropHint}
          </p>
        </div>
      </Dropzone>

      <p className="text-xs text-muted-foreground">
        {t.footer}
      </p>

      {busy && <p className="text-sm text-muted-foreground">{t.reading(archiveName || t.archiveWord)}</p>}
      <UnkernelBootProgress lang={lang} progress={progress} />

      {archiveName && !busy && !error && (
        <p className="text-sm text-muted-foreground">
          <span className="font-bold text-foreground">{archiveName}</span> — {t.fileCount(entries.length)}
        </p>
      )}

      {entries.length > 0 && (
        <ul className="space-y-2">
          {entries.map((entry, i) => (
            <li key={i} className="flex items-center gap-3 border-2 border-border bg-muted p-2">
              <span className="min-w-0 flex-1 truncate text-sm">{entry.name}</span>
              {entry.size > 0 && (
                <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(entry.size)}</span>
              )}
              <button
                onClick={() => download(entry)}
                title={t.download}
                className="border-2 border-border bg-muted p-1.5 shadow-brutal-sm press-brutal"
              >
                <Download className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {locked && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={e => { e.preventDefault(); void unlock(); }}
        >
          <label className="space-y-1 text-sm font-bold">
            <span className="block">{t.password}</span>
            <input
              type="password"
              autoComplete="off"
              value={password}
              onChange={e => setPassword(e.target.value)}
              disabled={unlockBusy}
              className="block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal"
            />
          </label>
          <Button type="submit" disabled={!password || unlockBusy}>{unlockBusy ? t.extracting : t.unlock}</Button>
        </form>
      )}

      {error && <Alert variant="error">{error}</Alert>}
    </div>
  );
}
