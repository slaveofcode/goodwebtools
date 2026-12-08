import { useEffect, useRef, useState } from 'react';
import { Plug, Unplug, Upload, X, FileUp } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { UnkernelInfo } from '@/components/unkernel/UnkernelInfo';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { useSerialEngine } from './useSerialEngine';
import { checkInputSize, safeName } from '@/services/unkernel/engine.lib';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import { BOARD_IDS, avrdudeArgs, avrdudeCopy, isHexFile, renderLog, type BoardId } from '@/tools/devices/avrdude.lib';
import type { Lang } from '@/i18n/config';

const MAX_LOG = 200_000;

export default function ArduinoUploader({ lang = 'en' }: { lang?: Lang }) {
  const t = avrdudeCopy[lang] ?? avrdudeCopy.en;
  const support = useUnkernelSupport();
  const [board, setBoard] = useState<BoardId>('uno');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const logRef = useRef<HTMLPreElement>(null);
  const { serialOk, conn, progress, connect, disconnect, session, abort } = useSerialEngine(t, { onError: setError, onStatus: setStatus });

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log]);

  const addFiles = (files: File[]) => {
    setError('');
    const f = files.find(x => isHexFile(x.name));
    if (!f) { setError(t.notHex); return; }
    const tooBig = checkInputSize(f.size, isMobileDevice(), lang);
    if (tooBig) { setError(tooBig); return; }
    setFile(f);
  };

  const upload = async () => {
    const s = session.current;
    if (!s || !file || busy) return;
    const ac = new AbortController();
    abort.current = ac;
    setBusy(true); setError(''); setStatus(''); setLog('');
    try {
      const name = safeName(file.name);
      const args = avrdudeArgs(board, name);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const { runOrThrow } = await import('@/services/unkernel/engine');
      await runOrThrow(s.engine, 'avrdude', args, {
        files: { [name]: bytes }, signal: ac.signal,
        onOutput: c => setLog(prev => (prev + c).slice(-MAX_LOG)),
      });
      setStatus(t.uploaded);
    } catch (e) {
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') { setStatus(t.cancelled); return; }
      setError(t.failed);
      const detail = (e as { stderrTail?: string }).stderrTail ?? ((e as Error).message || String(e));
      setLog(prev => prev || detail);
    } finally {
      if (abort.current === ac) abort.current = null;
      setBusy(false);
    }
  };

  const pct = progress ? bootPercent(progress) : null;
  const blocked = support !== null && !support.ok;
  const connected = conn === 'connected';
  const shown = renderLog(log);

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="arduino-uploader" needs="serial" />
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      {serialOk === false && <Alert variant="error"><p>{t.unsupportedBrowser}</p></Alert>}

      <div className="space-y-3 border-2 border-border p-3">
        <label className="block space-y-1 text-sm font-bold">
          <span className="block">{t.board}</span>
          <select
            value={board}
            onChange={e => setBoard(e.target.value as BoardId)}
            disabled={busy}
            className="block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal"
          >
            {BOARD_IDS.map(b => <option key={b} value={b}>{t.boards[b]}</option>)}
          </select>
        </label>
        {board === 'leonardo' && <p className="text-xs font-bold" data-testid="avr-leonardo">{t.leonardoNote}</p>}

        <div className="flex flex-wrap items-center gap-2">
          {!connected ? (
            <Button onClick={connect} disabled={conn === 'connecting' || blocked || serialOk === false}>
              <Plug className="h-4 w-4" aria-hidden="true" /> {t.connect}
            </Button>
          ) : (
            <Button variant="secondary" onClick={disconnect} disabled={busy}>
              <Unplug className="h-4 w-4" aria-hidden="true" /> {t.disconnect}
            </Button>
          )}
          {conn === 'connecting' && (
            <Button variant="secondary" onClick={disconnect} data-testid="avr-connect-cancel">
              <X className="h-4 w-4" aria-hidden="true" /> {t.cancel}
            </Button>
          )}
          <span data-testid="avr-conn" className="text-sm font-bold">
            {connected ? t.connected : conn === 'connecting' ? t.connecting : ''}
          </span>
        </div>
        {conn === 'connecting' && (
          pct !== null && progress?.phase === 'image'
            ? <ProgressBar percent={pct} label={t.downloading(Math.round(pct))} />
            : <p className="text-sm font-bold uppercase tracking-wide">{t.starting}</p>
        )}
        {!connected && conn === 'idle' && <p className="text-xs text-muted-foreground">{t.notConnected}</p>}
      </div>

      <div className="space-y-3 border-2 border-border p-3">
        <h2 className="text-sm font-bold uppercase tracking-wide">{t.sketch}</h2>
        <Dropzone onDrop={addFiles} accept=".hex" multiple={false}>
          <div className="space-y-1">
            <p className="flex items-center justify-center gap-2 text-lg font-bold"><FileUp className="h-5 w-5" aria-hidden="true" /> {t.drop}</p>
            <p className="text-sm text-muted-foreground">{t.dropSub}</p>
          </div>
        </Dropzone>
        <p className="text-xs text-muted-foreground">{t.hexHelp}</p>
        {file && (
          <div className="flex flex-wrap items-center gap-2" data-testid="avr-file">
            <span className="min-w-0 flex-1 break-all text-sm font-bold">{file.name}</span>
            <Button variant="ghost" onClick={() => setFile(null)} disabled={busy}>
              <X className="h-4 w-4" aria-hidden="true" /> {t.remove}
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={upload} disabled={!connected || busy || !file}>
            <Upload className="h-4 w-4" aria-hidden="true" /> {t.upload}
          </Button>
          {!file && <span className="text-xs text-muted-foreground">{t.needFile}</span>}
        </div>
        <p className="text-xs text-muted-foreground">{t.uploadHint}</p>
      </div>

      {busy && (
        <div className="space-y-2">
          <p className="text-sm font-bold uppercase tracking-wide">{t.running}</p>
          <Button variant="secondary" onClick={() => abort.current?.abort()}><X className="h-4 w-4" aria-hidden="true" /> {t.cancel}</Button>
        </div>
      )}

      <p role="status" aria-live="polite" data-testid="avr-status" className="text-sm font-bold">{status}</p>

      {error && <Alert variant="error"><p>{error}</p></Alert>}

      {(log || busy) && (
        <div className="space-y-1">
          <p className="text-xs font-bold">{t.log}</p>
          <pre
            ref={logRef}
            data-testid="avr-log"
            tabIndex={0}
            aria-label={t.log}
            className="max-h-72 overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-black p-2 font-mono text-xs text-neutral-200"
          >{shown}</pre>
        </div>
      )}
    </div>
  );
}
