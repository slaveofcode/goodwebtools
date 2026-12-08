import { useEffect, useRef, useState } from 'react';
import { Plug, Unplug, X, FileUp, Download } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { UnkernelInfo } from '@/components/unkernel/UnkernelInfo';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { useUsbEngine } from './useUsbEngine';
import { checkInputSize, safeName } from '@/services/unkernel/engine.lib';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import { REBOOTS, adbCommand, adbCopy, deviceHint, isApkFile, renderLog, type AdbAction } from '@/tools/devices/adb.lib';
import type { Lang } from '@/i18n/config';

const MAX_LOG = 200_000;
const QUICK: Exclude<AdbAction, 'install'>[] = ['devices', 'model', 'bootloader', 'fastboot-devices', 'fastboot-reboot'];

export default function AdbFastboot({ lang = 'en' }: { lang?: Lang }) {
  const t = adbCopy[lang] ?? adbCopy.en;
  const support = useUnkernelSupport();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<AdbAction | null>(null);
  const [log, setLog] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const logRef = useRef<HTMLPreElement>(null);
  /** The session whose adb server was last restarted; a new attach may leave stale USB state in it. */
  const resetFor = useRef<object | null>(null);
  const { usbOk, conn, progress, connect, disconnect, session, abort } = useUsbEngine(
    t,
    { onError: setError, onStatus: setStatus },
  );

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log]);

  const addFiles = (files: File[]) => {
    setError('');
    const f = files.find(x => isApkFile(x.name));
    if (!f) { setError(t.notApk); return; }
    const tooBig = checkInputSize(f.size, isMobileDevice(), lang);
    if (tooBig) { setError(tooBig); return; }
    setFile(f);
  };

  const run = async (action: AdbAction) => {
    const s = session.current;
    if (!s || busy) return;
    if (action === 'install' && !file) return;
    const ac = new AbortController();
    abort.current = ac;
    setBusy(action); setError(''); setStatus(''); setLog('');
    let acc = '';
    try {
      const files: Record<string, Uint8Array> = {};
      let name: string | undefined;
      if (action === 'install' && file) {
        name = safeName(file.name);
        files[name] = new Uint8Array(await file.arrayBuffer());
      }
      const { cmd, args } = adbCommand(action, name);
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const { runOrThrow } = await import('@/services/unkernel/engine');
      if (cmd === 'adb' && resetFor.current !== s) {
        // First adb call after an attach: restart the guest's adb server (ignore the outcome).
        resetFor.current = s;
        await s.engine.run('adb', ['kill-server'], { signal: ac.signal }).catch(() => {});
        if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      }
      await runOrThrow(s.engine, cmd, args, {
        files, signal: ac.signal,
        onOutput: c => { acc += c; setLog(prev => (prev + c).slice(-MAX_LOG)); },
      });
      if (REBOOTS.has(action)) {
        // The phone is about to re-enumerate as a new USB device: drop the session now, not on the event.
        await disconnect();
        setStatus(t.rebooting);
        return;
      }
      const hint = action === 'devices' ? deviceHint(acc) : null;
      setStatus(hint === 'unauthorized' ? t.hintUnauthorized : hint === 'none' ? t.hintNone : t.done);
    } catch (e) {
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') {
        // The phone vanishing mid-command aborts the run too; its reconnect message wins over "Cancelled.".
        if (session.current === s) setStatus(t.cancelled);
        return;
      }
      setError(t.failed);
      const detail = (e as { stderrTail?: string }).stderrTail ?? ((e as Error).message || String(e));
      setLog(prev => prev || detail);
    } finally {
      if (abort.current === ac) abort.current = null;
      setBusy(null);
    }
  };

  const pct = progress ? bootPercent(progress) : null;
  const blocked = support !== null && !support.ok;
  const connected = conn === 'connected';
  const shown = renderLog(log);

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="adb-fastboot" needs="usb" />
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      {usbOk === false && <Alert variant="error"><p>{t.unsupportedBrowser}</p></Alert>}

      <div className="space-y-3 border-2 border-border p-3">
        <div className="flex flex-wrap items-center gap-2">
          {!connected ? (
            <Button onClick={connect} disabled={conn === 'connecting' || blocked || usbOk === false}>
              <Plug className="h-4 w-4" aria-hidden="true" /> {t.connect}
            </Button>
          ) : (
            <Button variant="secondary" onClick={disconnect} disabled={busy !== null}>
              <Unplug className="h-4 w-4" aria-hidden="true" /> {t.disconnect}
            </Button>
          )}
          {conn === 'connecting' && (
            <Button variant="secondary" onClick={disconnect} data-testid="adb-connect-cancel">
              <X className="h-4 w-4" aria-hidden="true" /> {t.cancel}
            </Button>
          )}
          <span data-testid="adb-conn" className="text-sm font-bold">
            {connected ? t.connected : conn === 'connecting' ? t.connecting : ''}
          </span>
        </div>
        {conn === 'connecting' && (
          pct !== null && progress?.phase === 'image'
            ? <ProgressBar percent={pct} label={t.downloading(Math.round(pct))} />
            : <p className="text-sm font-bold uppercase tracking-wide">{t.starting}</p>
        )}
        {!connected && conn === 'idle' && <p className="text-xs text-muted-foreground">{t.notConnected}</p>}
        <p className="text-xs font-bold" data-testid="adb-warning">{t.serverWarning}</p>
        <p className="text-xs text-muted-foreground">{t.prepare}</p>
      </div>

      <div className="space-y-3 border-2 border-border p-3">
        <h2 className="text-sm font-bold uppercase tracking-wide">{t.actions}</h2>
        <div className="flex flex-wrap items-center gap-2">
          {QUICK.map(a => (
            <Button key={a} variant="secondary" onClick={() => run(a)} disabled={!connected || busy !== null}>{t.labels[a]}</Button>
          ))}
        </div>
        {!connected && <p className="text-xs text-muted-foreground">{t.needConnect}</p>}
      </div>

      <div className="space-y-3 border-2 border-border p-3">
        <h2 className="text-sm font-bold uppercase tracking-wide">{t.apk}</h2>
        <Dropzone onDrop={addFiles} accept=".apk" multiple={false}>
          <div className="space-y-1">
            <p className="flex items-center justify-center gap-2 text-lg font-bold"><FileUp className="h-5 w-5" aria-hidden="true" /> {t.drop}</p>
            <p className="text-sm text-muted-foreground">{t.dropSub}</p>
          </div>
        </Dropzone>
        {file && (
          <div className="flex flex-wrap items-center gap-2" data-testid="adb-file">
            <span className="min-w-0 flex-1 break-all text-sm font-bold">{file.name}</span>
            <Button variant="ghost" onClick={() => setFile(null)} disabled={busy !== null}>
              <X className="h-4 w-4" aria-hidden="true" /> {t.remove}
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => run('install')} disabled={!connected || busy !== null || !file}>
            <Download className="h-4 w-4" aria-hidden="true" /> {t.install}
          </Button>
          {!file && <span className="text-xs text-muted-foreground">{t.needFile}</span>}
        </div>
      </div>

      {busy && (
        <div className="space-y-2">
          <p className="text-sm font-bold uppercase tracking-wide">{t.running}</p>
          <Button variant="secondary" onClick={() => abort.current?.abort()}><X className="h-4 w-4" aria-hidden="true" /> {t.cancel}</Button>
        </div>
      )}

      <p role="status" aria-live="polite" data-testid="adb-status" className="text-sm font-bold">{status}</p>

      {error && <Alert variant="error"><p>{error}</p></Alert>}

      {(log || busy) && (
        <div className="space-y-1">
          <p className="text-xs font-bold">{t.log}</p>
          <pre
            ref={logRef}
            data-testid="adb-log"
            tabIndex={0}
            aria-label={t.log}
            className="max-h-72 overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-black p-2 font-mono text-xs text-neutral-200"
          >{shown}</pre>
        </div>
      )}
    </div>
  );
}
