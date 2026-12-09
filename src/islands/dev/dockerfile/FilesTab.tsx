import { useEffect, useRef, useState } from 'react';
import { Download, Eye, File as FileIcon, Folder, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { downloadService } from '@/services/download.service';
import { MAX_FILE_DOWNLOAD, MAX_PREVIEW, getArgv, lsArgv, parseLs, type Entry } from '@/tools/dev/dockerrun.lib';
import { useRun } from './RunPanel';

const join = (dir: string, name: string) => (dir === '/' ? `/${name}` : `${dir}/${name}`);
const fmtSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);

export function FilesTab() {
  const { t, container, busy, runQueued, showError, failText } = useRun();
  const [path, setPath] = useState('/');
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [preview, setPreview] = useState<{ name: string; text: string } | null>(null);
  const tried = useRef(false);

  const list = async (p: string) => {
    const res = await runQueued((engine, signal) => engine.run('sh', lsArgv(p), { signal }));
    if (!res) return;
    if (res.exitCode !== 0) { showError(failText(res.stderr, res.exitCode) ?? t.pathRefused); return; }
    setPath(p);
    setEntries(parseLs(res.stdout));
    setPreview(null);
  };

  // The first listing waits for a running action (opening the tab right after Cancel).
  // It is tried once: after a failure or a Cancel the "/" crumb lists again.
  useEffect(() => {
    if (!busy && !tried.current) { tried.current = true; void list('/'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, entries]);

  const fetchFile = async (full: string) => {
    const res = await runQueued((engine, signal) => engine.run('sh', getArgv(full, 'out/file'), { outputs: ['out/file'], signal }));
    if (!res) return null;
    if (res.exitCode !== 0) { showError(failText(res.stderr, res.exitCode) ?? t.pathRefused); return null; }
    return res.files['out/file'] ?? new Uint8Array();
  };

  const download = async (e: Entry) => {
    const bytes = await fetchFile(join(path, e.name));
    if (!bytes) return;
    try { await downloadService.download(new Blob([bytes as BlobPart], { type: 'application/octet-stream' }), e.name); }
    catch (err) { if ((err as Error)?.name !== 'AbortError') showError((err as Error).message || String(err)); }
  };

  const show = async (e: Entry) => {
    const bytes = await fetchFile(join(path, e.name));
    if (!bytes) return;
    let text: string;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = t.binary; }
    setPreview({ name: e.name, text });
  };

  const parts = path.split('/').filter(Boolean);
  const workdir = container?.config?.workingDir;

  return (
    <div className="space-y-2" data-testid="dfr-files">
      <div className="flex flex-wrap items-center gap-1 font-mono text-xs">
        <button type="button" onClick={() => list('/')} disabled={busy} className="underline decoration-2 underline-offset-2">/</button>
        {parts.map((p, i) => (
          <span key={i} className="flex items-center gap-1">
            <button type="button" onClick={() => list(`/${parts.slice(0, i + 1).join('/')}`)} disabled={busy} className="underline decoration-2 underline-offset-2">{p}</button>
            {i < parts.length - 1 && <span aria-hidden="true">/</span>}
          </span>
        ))}
        {workdir && workdir !== '/' && (
          <Button variant="ghost" onClick={() => list(workdir)} disabled={busy} className="ml-2 px-2 py-1 text-xs" data-testid="dfr-files-workdir">{t.goWorkdir}</Button>
        )}
      </div>
      {entries?.length === 0 && <p className="text-sm text-muted-foreground">{t.empty}</p>}
      {entries && entries.length > 0 && (
        <ul className="max-h-96 divide-y-2 divide-border overflow-auto border-2 border-border text-sm">
          {entries.map(e => (
            <li key={e.name} data-testid="dfr-file-row" className="flex flex-wrap items-center gap-2 px-2 py-1">
              {e.type === 'dir' ? <Folder className="h-4 w-4 shrink-0" aria-hidden="true" /> : e.type === 'link' ? <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" /> : <FileIcon className="h-4 w-4 shrink-0" aria-hidden="true" />}
              {e.type === 'dir'
                ? <button type="button" onClick={() => list(join(path, e.name))} disabled={busy} className="min-w-0 break-all text-left font-mono font-bold underline decoration-2 underline-offset-2">{e.name}</button>
                : <span className="min-w-0 break-all font-mono">{e.name}</span>}
              {e.type === 'link' && e.target !== undefined && (
                <>
                  <span className="min-w-0 break-all font-mono text-xs text-muted-foreground">{t.link(e.target)}</span>
                  <button type="button" onClick={() => list(join(path, e.name))} disabled={busy} className="text-xs underline decoration-2 underline-offset-2">{t.open}</button>
                </>
              )}
              <span className="ml-auto font-mono text-xs text-muted-foreground">{e.mode}{e.type === 'file' ? ` · ${fmtSize(e.size)}` : ''}</span>
              {e.type === 'file' && (
                <span className="flex gap-1">
                  {e.size <= MAX_PREVIEW && (
                    <Button variant="ghost" onClick={() => show(e)} disabled={busy} className="px-2 py-1 text-xs" data-testid="dfr-file-preview"><Eye className="h-3 w-3" aria-hidden="true" /> {t.preview}</Button>
                  )}
                  <Button variant="ghost" onClick={() => download(e)} disabled={busy || e.size > MAX_FILE_DOWNLOAD} title={e.size > MAX_FILE_DOWNLOAD ? t.tooBigToDownload : undefined}
                    className="px-2 py-1 text-xs" data-testid="dfr-file-download"><Download className="h-3 w-3" aria-hidden="true" /> {t.download}</Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {preview && (
        <div className="space-y-1">
          <p className="font-mono text-xs font-bold">{join(path, preview.name)}</p>
          <pre data-testid="dfr-preview" className="max-h-80 overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-surface p-2 font-mono text-xs">{preview.text}</pre>
        </div>
      )}
    </div>
  );
}
