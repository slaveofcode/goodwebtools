import { useEffect, useRef, useState } from 'react';
import { Download, X, FileArchive } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { UnkernelToggle } from '@/components/unkernel/UnkernelToggle';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { useUnkernelEnabled } from '@/stores/unkernel.store';
import { UnkernelBootProgress } from '@/components/unkernel/UnkernelBootProgress';
import { checkInputSize, stderrTail, uniqueNames } from '@/services/unkernel/engine.lib';
import type { EngineProgress } from '@/services/unkernel/engine';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import { sevenCreateArgs } from '@/tools/files/sevenzip.lib';
import { downloadService } from '@/services/download';
import { formatBytes } from '@/tools/image/canvas.lib';
import { createZip, extractZip, type ZipEntry } from '@/tools/files/zip.lib';
import type { Lang } from '@/i18n/config';

type Mode = 'create' | 'extract';

const TR: Record<Lang, {
  createZip: string;
  extractZip: string;
  couldNotCreate: string;
  couldNotRead: string;
  dropFiles: string;
  bundleHint: string;
  remove: string;
  zipping: string;
  createZipCount: (n: number) => string;
  total: (s: string) => string;
  clear: string;
  dropZip: string;
  listHint: string;
  reading: string;
  fileCount: (n: number) => string;
  download: string;
  format: string;
  level: string;
  levelFast: string;
  levelNormal: string;
  levelMax: string;
  password: string;
  passwordHelp: string;
  create7z: (n: number) => string;
  sevenFailed: string;
  noOutput: string;
  cancel: string;
}> = {
  en: {
    createZip: 'Create ZIP',
    extractZip: 'Extract ZIP',
    couldNotCreate: 'Could not create the archive.',
    couldNotRead: 'Could not read the archive.',
    dropFiles: 'Drop files or click to browse',
    bundleHint: 'Bundle any files into a single .zip — all in your browser',
    remove: 'Remove',
    zipping: 'Zipping…',
    createZipCount: (n) => `Create ZIP (${n} file${n === 1 ? '' : 's'})`,
    total: (s) => `${s} total`,
    clear: 'Clear',
    dropZip: 'Drop a .zip or click to browse',
    listHint: 'List its contents and download any file',
    reading: 'reading…',
    fileCount: (n) => `${n} file${n === 1 ? '' : 's'}`,
    download: 'Download',
    format: 'Format',
    level: 'Compression',
    levelFast: 'Fast',
    levelNormal: 'Normal',
    levelMax: 'Maximum',
    password: 'Password (optional)',
    passwordHelp: 'A password encrypts the contents and the file names.',
    create7z: (n) => `Create 7z (${n} file${n === 1 ? '' : 's'})`,
    sevenFailed: 'Could not create the .7z archive.',
    noOutput: 'The Linux engine produced no archive.',
    cancel: 'Cancel',
  },
  id: {
    createZip: 'Buat ZIP',
    extractZip: 'Ekstrak ZIP',
    couldNotCreate: 'Tidak dapat membuat arsip.',
    couldNotRead: 'Tidak dapat membaca arsip.',
    dropFiles: 'Letakkan file atau klik untuk menjelajah',
    bundleHint: 'Gabungkan file apa pun ke dalam satu .zip — semua di browser Anda',
    remove: 'Hapus',
    zipping: 'Membuat ZIP…',
    createZipCount: (n) => `Buat ZIP (${n} file)`,
    total: (s) => `${s} total`,
    clear: 'Bersihkan',
    dropZip: 'Letakkan file .zip atau klik untuk menjelajah',
    listHint: 'Tampilkan isinya dan unduh file mana pun',
    reading: 'membaca…',
    fileCount: (n) => `${n} file`,
    download: 'Unduh',
    format: 'Format',
    level: 'Kompresi',
    levelFast: 'Cepat',
    levelNormal: 'Normal',
    levelMax: 'Maksimum',
    password: 'Kata sandi (opsional)',
    passwordHelp: 'Kata sandi mengenkripsi isi dan nama file.',
    create7z: (n) => `Buat 7z (${n} file)`,
    sevenFailed: 'Tidak dapat membuat arsip .7z.',
    noOutput: 'Mesin Linux tidak menghasilkan arsip.',
    cancel: 'Batal',
  },
};

let counter = 0;

export default function ZipTool({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [mode, setMode] = useState<Mode>('create');
  // Create mode: files queued for zipping.
  const [items, setItems] = useState<{ id: string; file: File }[]>([]);
  // Extract mode: entries pulled out of an uploaded archive.
  const [entries, setEntries] = useState<ZipEntry[]>([]);
  const [archiveName, setArchiveName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [format, setFormat] = useState<'zip' | '7z'>('zip');
  const [level, setLevel] = useState<1 | 5 | 9>(5);
  const [password, setPassword] = useState('');
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [sevenRunning, setSevenRunning] = useState(false);
  const abort = useRef<AbortController | null>(null);
  // .7z is offered only while the global switch is on AND this browser supports the Linux engine.
  const [unkernelOn] = useUnkernelEnabled();
  const support = useUnkernelSupport();
  const engineOn = unkernelOn && support?.ok === true;
  const use7z = engineOn && format === '7z';

  useEffect(() => () => abort.current?.abort(), []);

  useEffect(() => {
    // Leaving the mode cancels a .7z still being built from the old list.
    abort.current?.abort();
    setItems([]);
    setEntries([]);
    setArchiveName('');
    setError('');
  }, [mode]);

  // Changing the list cancels a .7z still being built from the old one, so the download
  // never misses files the list now shows.
  const addFiles = (files: File[]) => {
    abort.current?.abort();
    setError('');
    setItems(prev => [...prev, ...files.map(file => ({ id: `f${counter++}`, file }))]);
  };

  const removeItem = (id: string) => { abort.current?.abort(); setItems(prev => prev.filter(i => i.id !== id)); };

  const clearItems = () => { abort.current?.abort(); setItems([]); };

  const make7z = async () => {
    const ac = new AbortController();
    abort.current = ac;
    setSevenRunning(true);
    try {
      const total = items.reduce((sum, i) => sum + i.file.size, 0);
      const tooBig = checkInputSize(total, isMobileDevice(), lang);
      if (tooBig) { setError(tooBig); return; }
      const names = uniqueNames(items.map(i => i.file.name));
      const files: Record<string, Uint8Array> = {};
      for (let i = 0; i < items.length; i++) files[names[i]] = new Uint8Array(await items[i].file.arrayBuffer());
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ signal: ac.signal, onProgress: p => { if (!ac.signal.aborted) setProgress(p); } });
      if (ac.signal.aborted) return;
      setProgress(null);
      const out = 'archive.7z';
      const r = await runOrThrow(engine, '7zz', sevenCreateArgs(out, names, { password: password || undefined, level }), { files, outputs: [out], signal: ac.signal });
      if (ac.signal.aborted) return;
      const bytes = r.files[out];
      if (!bytes || bytes.length === 0) { setError(`${t.noOutput} ${stderrTail(r.stderr)}`.trim()); return; }
      await downloadService.download(new Blob([bytes as BlobPart], { type: 'application/x-7z-compressed' }), out);
    } catch (e) {
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') return;
      setError(`${t.sevenFailed} ${(e as { stderrTail?: string }).stderrTail ?? ''}`.trim());
    } finally {
      if (abort.current === ac) abort.current = null;
      setProgress(null);
      setSevenRunning(false);
    }
  };

  const makeZip = async () => {
    if (items.length === 0) return;
    setBusy(true);
    setError('');
    try {
      if (use7z) { await make7z(); return; }
      const zipEntries: ZipEntry[] = await Promise.all(
        items.map(async ({ file }) => ({ name: file.name, data: new Uint8Array(await file.arrayBuffer()) }))
      );
      const zipped = createZip(zipEntries);
      await downloadService.download(new Blob([zipped], { type: 'application/zip' }), 'archive.zip');
    } catch (e) {
      setError(e instanceof Error ? e.message : t.couldNotCreate);
    } finally {
      setBusy(false);
    }
  };

  const openArchive = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setBusy(true);
    setError('');
    setEntries([]);
    setArchiveName(file.name);
    try {
      setEntries(extractZip(new Uint8Array(await file.arrayBuffer())));
    } catch (e) {
      setError(e instanceof Error ? e.message : t.couldNotRead);
    } finally {
      setBusy(false);
    }
  };

  const downloadEntry = (entry: ZipEntry) => {
    const name = entry.name.split('/').pop() || entry.name;
    downloadService.download(new Blob([entry.data]), name);
  };

  const totalSize = items.reduce((sum, i) => sum + i.file.size, 0);

  return (
    <div className="space-y-4">
      <UnkernelToggle lang={lang} toolId="zip" />
      <div className="flex gap-2">
        <Button variant={mode === 'create' ? 'primary' : 'secondary'} aria-pressed={mode === 'create'} onClick={() => setMode('create')}>
          <FileArchive className="h-4 w-4" />
          {t.createZip}
        </Button>
        <Button variant={mode === 'extract' ? 'primary' : 'secondary'} aria-pressed={mode === 'extract'} onClick={() => setMode('extract')}>
          <Download className="h-4 w-4" />
          {t.extractZip}
        </Button>
      </div>

      {mode === 'create' ? (
        <>
          <Dropzone onDrop={addFiles} multiple>
            <div className="space-y-1">
              <p className="text-lg font-bold">{t.dropFiles}</p>
              <p className="text-sm text-muted-foreground">{t.bundleHint}</p>
            </div>
          </Dropzone>

          {items.length > 0 && (
            <ul className="space-y-2">
              {items.map(({ id, file }) => (
                <li key={id} className="flex items-center gap-3 border-2 border-border bg-muted p-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(file.size)}</span>
                  <button onClick={() => removeItem(id)} title={t.remove} className="border-2 border-border bg-muted p-1.5 shadow-brutal-sm press-brutal">
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {engineOn && (
            <div className="space-y-2 border-2 border-border p-3">
              <div className="flex flex-wrap items-end gap-4">
                <label className="space-y-1 text-sm font-bold">
                  <span className="block">{t.format}</span>
                  <select
                    value={format}
                    onChange={e => setFormat(e.target.value as 'zip' | '7z')}
                    disabled={busy}
                    className="block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal"
                  >
                    <option value="zip">.zip</option>
                    <option value="7z">.7z (beta)</option>
                  </select>
                </label>
                {format === '7z' && (
                  <>
                    <label className="space-y-1 text-sm font-bold">
                      <span className="block">{t.level}</span>
                      <select
                        value={level}
                        onChange={e => setLevel(Number(e.target.value) as 1 | 5 | 9)}
                        disabled={busy}
                        className="block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal"
                      >
                        <option value={1}>{t.levelFast}</option>
                        <option value={5}>{t.levelNormal}</option>
                        <option value={9}>{t.levelMax}</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-sm font-bold">
                      <span className="block">{t.password}</span>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        disabled={busy}
                        className="block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal"
                      />
                    </label>
                  </>
                )}
              </div>
              {format === '7z' && <p className="text-xs text-muted-foreground">{t.passwordHelp}</p>}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={makeZip} disabled={items.length === 0 || busy}>
              {busy ? t.zipping : use7z ? t.create7z(items.length) : t.createZipCount(items.length)}
            </Button>
            {items.length > 0 && (
              <>
                <span className="text-sm text-muted-foreground">{t.total(formatBytes(totalSize))}</span>
                <Button variant="ghost" onClick={clearItems}>{t.clear}</Button>
              </>
            )}
            {sevenRunning && <Button variant="secondary" onClick={() => abort.current?.abort()}><X className="h-4 w-4" aria-hidden="true" /> {t.cancel}</Button>}
          </div>
          <UnkernelBootProgress lang={lang} progress={progress} />
        </>
      ) : (
        <>
          <Dropzone onDrop={openArchive} accept=".zip,application/zip,application/x-zip-compressed" multiple={false}>
            <div className="space-y-1">
              <p className="text-lg font-bold">{t.dropZip}</p>
              <p className="text-sm text-muted-foreground">{t.listHint}</p>
            </div>
          </Dropzone>

          {archiveName && !error && (
            <p className="text-sm text-muted-foreground">
              <span className="font-bold text-foreground">{archiveName}</span> — {busy ? t.reading : t.fileCount(entries.length)}
            </p>
          )}

          {entries.length > 0 && (
            <ul className="space-y-2">
              {entries.map((entry, i) => (
                <li key={i} className="flex items-center gap-3 border-2 border-border bg-muted p-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{entry.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(entry.data.length)}</span>
                  <button onClick={() => downloadEntry(entry)} title={t.download} className="border-2 border-border bg-muted p-1.5 shadow-brutal-sm press-brutal">
                    <Download className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {error && <Alert variant="error">{error}</Alert>}
    </div>
  );
}
