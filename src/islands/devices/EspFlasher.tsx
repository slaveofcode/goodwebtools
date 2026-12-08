import { useEffect, useRef, useState } from 'react';
import { Cpu, Plug, Unplug, Zap, Eraser, X, FileUp } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { UnkernelInfo } from '@/components/unkernel/UnkernelInfo';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { checkInputSize, uniqueNames } from '@/services/unkernel/engine.lib';
import type { EngineProgress, UnkernelEngine } from '@/services/unkernel/engine';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import { ESP_BAUDS, chipFromLog, esptoolArgs, espCopy, isFlashOffset, renderLog, type EspAction } from '@/tools/devices/esptool.lib';
import type { Lang } from '@/i18n/config';

type Conn = 'idle' | 'connecting' | 'connected';
interface Image { id: number; file: File; offset: string }
interface Session { engine: UnkernelEngine; detach: () => Promise<void> }
interface SerialNav { requestPort(): Promise<{ addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void }> }

const MAX_LOG = 200_000;

export default function EspFlasher({ lang = 'en' }: { lang?: Lang }) {
  const t = espCopy[lang] ?? espCopy.en;
  const support = useUnkernelSupport();
  const [serialOk, setSerialOk] = useState<boolean | null>(null);
  const [conn, setConn] = useState<Conn>('idle');
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [baud, setBaud] = useState(115200);
  const [images, setImages] = useState<Image[]>([]);
  const [busy, setBusy] = useState<EspAction | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);
  const [log, setLog] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const nextId = useRef(1);
  const logRef = useRef<HTMLPreElement>(null);
  const abort = useRef<AbortController | null>(null);
  const session = useRef<Session | null>(null);
  /** Bumped by every connect/disconnect/unmount so a stale boot is dropped. */
  const gen = useRef(0);
  const booting = useRef<number | null>(null);

  useEffect(() => { setSerialOk(typeof navigator !== 'undefined' && !!(navigator as unknown as { serial?: unknown }).serial); }, []);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log]);

  const closeSession = async (stopEngine: boolean) => {
    const s = session.current;
    session.current = null;
    if (!s) return;
    await s.detach().catch(() => {});
    if (stopEngine) await s.engine.stop().catch(() => {});
  };

  useEffect(() => () => {
    gen.current++;
    abort.current?.abort();
    void closeSession(true);
  }, []);

  const connect = async () => {
    const serial = (navigator as unknown as { serial?: SerialNav }).serial;
    if (!serial) { setError(t.unsupportedBrowser); return; }
    setError(''); setStatus('');
    // Web Serial's picker needs the click's user gesture, so ask for the port first.
    let port: Awaited<ReturnType<SerialNav['requestPort']>>;
    try { port = await serial.requestPort(); }
    catch (e) {
      if ((e as Error)?.name === 'NotFoundError') setStatus(t.portCancelled);
      else setError(`${t.connectFailed} ${(e as Error)?.message ?? ''}`.trim());
      return;
    }
    const id = ++gen.current;
    booting.current = id;
    setConn('connecting'); setProgress(null);
    try {
      const { getEngine } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ serial: true, onProgress: p => { if (id === gen.current) setProgress(p); } });
      if (id !== gen.current) {
        // Abandoned (disconnect or unmount) mid-boot: stop the VM unless a newer connect uses it.
        const newer = booting.current !== null && booting.current > id;
        if (!newer && session.current?.engine !== engine) void engine.stop().catch(() => {});
        return;
      }
      const detach = await engine.attachSerial(port);
      if (id !== gen.current) { await detach().catch(() => {}); return; }
      session.current = { engine, detach };
      const onGone = () => {
        if (session.current?.detach === detach) { session.current = null; abort.current?.abort(); setConn('idle'); setStatus(''); }
        void detach().catch(() => {});
      };
      port.addEventListener?.('disconnect', onGone);
      setConn('connected');
    } catch (e) {
      if (id !== gen.current) return;
      setConn('idle');
      setError(`${t.connectFailed} ${(e as Error)?.message ?? String(e)}`.trim());
    } finally {
      if (booting.current === id) booting.current = null;
    }
  };

  const disconnect = async () => {
    gen.current++;
    abort.current?.abort();
    setConn('idle'); setConfirmErase(false);
    await closeSession(false);
  };

  const addFiles = (files: File[]) => {
    setError('');
    const added: Image[] = [];
    for (const f of files) {
      if (!/\.bin$/i.test(f.name)) { setError(t.notBin); continue; }
      const tooBig = checkInputSize(f.size, isMobileDevice());
      if (tooBig) { setError(tooBig); continue; }
      added.push({ id: nextId.current++, file: f, offset: '' });
    }
    if (added.length === 0) return;
    setImages(prev => {
      const all = [...prev, ...added];
      // A lone image is usually one merged image at 0x0; others need the user's offsets.
      if (all.length === 1) all[0] = { ...all[0], offset: '0x0' };
      return all;
    });
  };

  const run = async (action: EspAction) => {
    const s = session.current;
    if (!s || busy) return;
    const ac = new AbortController();
    abort.current = ac;
    setBusy(action); setConfirmErase(false); setError(''); setStatus(''); setLog('');
    let acc = '';
    try {
      let imgs: { offset: string; name: string }[] | undefined;
      const files: Record<string, Uint8Array> = {};
      if (action === 'flash') {
        const names = uniqueNames(images.map(i => i.file.name));
        imgs = images.map((im, i) => ({ offset: im.offset.trim(), name: names[i] }));
        for (let i = 0; i < images.length; i++) files[names[i]] = new Uint8Array(await images[i].file.arrayBuffer());
      }
      const args = esptoolArgs(action, { baud, images: imgs });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const r = await s.engine.run('esptool', args, {
        files, signal: ac.signal,
        onOutput: c => { acc += c; setLog(prev => (prev + c).slice(-MAX_LOG)); },
      });
      if (r.exitCode !== 0) { setError(t.failed); setStatus(''); return; }
      const found = chipFromLog(renderLog(acc));
      setStatus(action === 'chip-id' ? (found ? t.detected(found) : t.actionLabel['chip-id']) : action === 'flash' ? t.flashed : t.erased);
    } catch (e) {
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') { setStatus(t.cancelled); return; }
      setError(t.failed);
      setLog(prev => prev || ((e as Error).message || String(e)));
    } finally {
      if (abort.current === ac) abort.current = null;
      setBusy(null);
    }
  };

  const cancel = () => abort.current?.abort();

  const pct = progress ? bootPercent(progress) : null;
  const blocked = support !== null && !support.ok;
  const connected = conn === 'connected';
  const offsetsOk = images.length > 0 && images.every(i => isFlashOffset(i.offset));
  const shown = renderLog(log);

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="esp-flasher" needs="serial" />
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      {serialOk === false && <Alert variant="error"><p>{t.unsupportedBrowser}</p></Alert>}

      <div className="space-y-3 border-2 border-border p-3">
        <div className="flex flex-wrap items-center gap-2">
          {!connected ? (
            <Button onClick={connect} disabled={conn === 'connecting' || blocked || serialOk === false}>
              <Plug className="h-4 w-4" aria-hidden="true" /> {t.connect}
            </Button>
          ) : (
            <Button variant="secondary" onClick={disconnect} disabled={busy !== null}>
              <Unplug className="h-4 w-4" aria-hidden="true" /> {t.disconnect}
            </Button>
          )}
          <span data-testid="esp-conn" className="text-sm font-bold">
            {connected ? t.connected : conn === 'connecting' ? t.connecting : ''}
          </span>
        </div>

        {conn === 'connecting' && (
          pct !== null && progress?.phase === 'image'
            ? <ProgressBar percent={pct} label={t.downloading(Math.round(pct))} />
            : <p className="text-sm font-bold uppercase tracking-wide">{t.starting}</p>
        )}
        {!connected && conn === 'idle' && <p className="text-xs text-muted-foreground">{t.notConnected}</p>}

        <label className="block space-y-1 text-sm font-bold">
          <span className="block">{t.baud}</span>
          <select
            value={baud}
            onChange={e => setBaud(Number(e.target.value))}
            disabled={busy !== null}
            aria-describedby="esp-baud-hint"
            className="block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal"
          >
            {ESP_BAUDS.map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
        <p id="esp-baud-hint" className="text-xs text-muted-foreground">{t.baudHelp}</p>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => run('chip-id')} disabled={!connected || busy !== null}>
            <Cpu className="h-4 w-4" aria-hidden="true" /> {t.chipInfo}
          </Button>
          <Button variant="secondary" onClick={() => setConfirmErase(true)} disabled={!connected || busy !== null}>
            <Eraser className="h-4 w-4" aria-hidden="true" /> {t.erase}
          </Button>
        </div>
        {confirmErase && (
          <div className="space-y-2 border-2 border-border bg-surface p-3" role="group" aria-label={t.erase}>
            <p className="text-sm font-bold">{t.eraseAsk}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => run('erase')} disabled={!connected || busy !== null}>{t.eraseYes}</Button>
              <Button variant="ghost" onClick={() => setConfirmErase(false)}>{t.eraseNo}</Button>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3 border-2 border-border p-3">
        <h2 className="text-sm font-bold uppercase tracking-wide">{t.firmware}</h2>
        <Dropzone onDrop={addFiles} accept=".bin" multiple>
          <div className="space-y-1">
            <p className="flex items-center justify-center gap-2 text-lg font-bold"><FileUp className="h-5 w-5" aria-hidden="true" /> {t.drop}</p>
            <p className="text-sm text-muted-foreground">{t.dropSub}</p>
          </div>
        </Dropzone>
        {images.length > 0 && (
          <ul className="space-y-2">
            {images.map(im => (
              <li key={im.id} className="flex flex-wrap items-end gap-2" data-testid="esp-image">
                <span className="min-w-0 flex-1 break-all text-sm font-bold">{im.file.name}</span>
                <label className="block text-xs font-bold">
                  <span className="block">{t.offset}</span>
                  <input
                    value={im.offset}
                    onChange={e => { const v = e.target.value; setImages(prev => prev.map(p => (p.id === im.id ? { ...p, offset: v } : p))); }}
                    disabled={busy !== null}
                    placeholder="0x0"
                    spellCheck={false}
                    aria-label={`${t.offset} ${im.file.name}`}
                    aria-invalid={im.offset !== '' && !isFlashOffset(im.offset)}
                    className="block w-28 border-2 border-border bg-background px-2 py-1.5 font-mono text-sm font-normal"
                  />
                </label>
                <Button variant="ghost" onClick={() => setImages(prev => prev.filter(p => p.id !== im.id))} disabled={busy !== null}>
                  <X className="h-4 w-4" aria-hidden="true" /> {t.remove}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">{t.offsetHelp}</p>
        {images.length > 0 && !offsetsOk && <p className="text-xs font-bold text-red-600 dark:text-red-400">{t.badOffset}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => run('flash')} disabled={!connected || busy !== null || !offsetsOk}>
            <Zap className="h-4 w-4" aria-hidden="true" /> {t.flash}
          </Button>
          {images.length === 0 && <span className="text-xs text-muted-foreground">{t.needFiles}</span>}
        </div>
        <p className="text-xs text-muted-foreground">{t.flashHint}</p>
      </div>

      {busy && (
        <div className="space-y-2">
          <p className="text-sm font-bold uppercase tracking-wide">{t.running(t.actionLabel[busy])}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={cancel}><X className="h-4 w-4" aria-hidden="true" /> {t.cancel}</Button>
            {busy === 'flash' && <span className="text-xs text-muted-foreground">{t.cancelWarn}</span>}
          </div>
        </div>
      )}

      <p role="status" aria-live="polite" data-testid="esp-status" className="text-sm font-bold">{status}</p>

      {error && <Alert variant="error"><p>{error}</p></Alert>}

      {(log || busy) && (
        <div className="space-y-1">
          <p className="text-xs font-bold">{t.log}</p>
          <pre
            ref={logRef}
            data-testid="esp-log"
            tabIndex={0}
            aria-label={t.log}
            className="max-h-72 overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-black p-2 font-mono text-xs text-neutral-200"
          >{shown}</pre>
        </div>
      )}
    </div>
  );
}
