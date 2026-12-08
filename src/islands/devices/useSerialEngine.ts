import { useEffect, useRef, useState } from 'react';
import type { EngineProgress, UnkernelEngine } from '@/services/unkernel/engine';

export type SerialConn = 'idle' | 'connecting' | 'connected';
interface Session { engine: UnkernelEngine; detach: () => Promise<void> }
interface SerialPortLike { addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void }
interface SerialNav { requestPort(): Promise<SerialPortLike> }

export interface SerialMessages { unsupportedBrowser: string; portCancelled: string; connectFailed: string }
export interface SerialCallbacks {
  /** An error to show (connect failures, unsupported browser). */
  onError: (msg: string) => void;
  /** A neutral status line ('' clears it). */
  onStatus: (msg: string) => void;
}

/**
 * Web Serial + unkernel lifecycle shared by the device tools: ask for a port (needs the click's
 * user gesture), boot the engine, attach the port as /dev/ttyACM0, and tear it all down on
 * disconnect, unplug or unmount. A generation counter drops stale boots.
 */
export function useSerialEngine(messages: SerialMessages, cb: SerialCallbacks) {
  const [serialOk, setSerialOk] = useState<boolean | null>(null);
  const [conn, setConn] = useState<SerialConn>('idle');
  const [progress, setProgress] = useState<EngineProgress | null>(null);

  const abort = useRef<AbortController | null>(null);
  const session = useRef<Session | null>(null);
  /** Bumped by every connect/disconnect/unmount so a stale boot is dropped. */
  const gen = useRef(0);
  const booting = useRef<number | null>(null);
  const msgRef = useRef(messages);
  const cbRef = useRef(cb);
  msgRef.current = messages;
  cbRef.current = cb;

  useEffect(() => { setSerialOk(typeof navigator !== 'undefined' && !!(navigator as unknown as { serial?: unknown }).serial); }, []);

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
    const t = msgRef.current;
    const serial = (navigator as unknown as { serial?: SerialNav }).serial;
    if (!serial) { cbRef.current.onError(t.unsupportedBrowser); return; }
    cbRef.current.onError(''); cbRef.current.onStatus('');
    let port: SerialPortLike;
    try { port = await serial.requestPort(); }
    catch (e) {
      if ((e as Error)?.name === 'NotFoundError') cbRef.current.onStatus(t.portCancelled);
      else cbRef.current.onError(`${t.connectFailed} ${(e as Error)?.message ?? ''}`.trim());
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
        port.removeEventListener?.('disconnect', onGone);
        if (session.current?.detach === detach) { session.current = null; abort.current?.abort(); setConn('idle'); cbRef.current.onStatus(''); }
        void detach().catch(() => {});
      };
      port.addEventListener?.('disconnect', onGone);
      setConn('connected');
    } catch (e) {
      if (id !== gen.current) return;
      setConn('idle');
      cbRef.current.onError(`${t.connectFailed} ${(e as Error)?.message ?? String(e)}`.trim());
    } finally {
      if (booting.current === id) booting.current = null;
    }
  };

  const disconnect = async () => {
    gen.current++;
    abort.current?.abort();
    setConn('idle');
    await closeSession(false);
  };

  return { serialOk, conn, progress, connect, disconnect, session, abort };
}
