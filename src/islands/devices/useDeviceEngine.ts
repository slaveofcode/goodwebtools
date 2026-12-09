import { useEffect, useRef, useState } from 'react';
import type { EngineProgress, UnkernelEngine } from '@/services/unkernel/engine';

export type SerialConn = 'idle' | 'connecting' | 'connected';
interface Session { engine: UnkernelEngine; detach: () => Promise<void>; unwatch: () => void }

/** What differs between Web Serial and WebUSB; the lifecycle around it is shared. */
export interface DeviceTransport<H> {
  /** Whether this browser has the API. */
  available(): boolean;
  /** The browser's picker (needs the click's user gesture). A cancel rejects with NotFoundError. */
  request(): Promise<H>;
  /** Passed to getEngine so the VM gets the matching virtual controller. */
  engine: { serial?: boolean; usb?: boolean };
  attach(engine: UnkernelEngine, handle: H): Promise<() => Promise<void>>;
  /** Calls `cb` when the device is unplugged or re-enumerates; returns the unsubscribe. */
  watchGone(handle: H, cb: () => void): () => void;
}

export interface SerialMessages {
  unsupportedBrowser: string; portCancelled: string; connectFailed: string;
  /** Shown when the device disappears while connected (WebUSB: phones re-enumerate after a reboot). */
  deviceGone?: string;
}
export interface SerialCallbacks {
  /** An error to show (connect failures, unsupported browser). */
  onError: (msg: string) => void;
  /** A neutral status line ('' clears it). */
  onStatus: (msg: string) => void;
}

/**
 * Device + unkernel lifecycle shared by the device tools (see useSerialEngine, useUsbEngine):
 * ask for a device (needs the click's user gesture), boot the engine, attach the device to the
 * guest, and tear it all down on disconnect, unplug or unmount. A generation counter drops
 * stale boots.
 */
export function useDeviceEngine<H>(transport: DeviceTransport<H>, messages: SerialMessages, cb: SerialCallbacks) {
  const [ok, setOk] = useState<boolean | null>(null);
  const [conn, setConn] = useState<SerialConn>('idle');
  const [progress, setProgress] = useState<EngineProgress | null>(null);

  const abort = useRef<AbortController | null>(null);
  const session = useRef<Session | null>(null);
  /** Bumped by every connect/disconnect/unmount so a stale boot is dropped. */
  const gen = useRef(0);
  const booting = useRef<number | null>(null);
  /** Cancels the wait for the engine (and the boot itself when nobody else waits). */
  const bootAbort = useRef<AbortController | null>(null);
  const msgRef = useRef(messages);
  const cbRef = useRef(cb);
  msgRef.current = messages;
  cbRef.current = cb;

  useEffect(() => { setOk(transport.available()); }, [transport]);

  const closeSession = async (stopEngine: boolean) => {
    const s = session.current;
    session.current = null;
    if (!s) return;
    s.unwatch();
    await s.detach().catch(() => {});
    if (stopEngine) await s.engine.stop().catch(() => {});
  };

  useEffect(() => () => {
    gen.current++;
    bootAbort.current?.abort();
    abort.current?.abort();
    void closeSession(true);
  }, []);

  const connect = async () => {
    const t = msgRef.current;
    if (!transport.available()) { cbRef.current.onError(t.unsupportedBrowser); return; }
    cbRef.current.onError(''); cbRef.current.onStatus('');
    let handle: H;
    try { handle = await transport.request(); }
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
      bootAbort.current?.abort();
      const ac = new AbortController();
      bootAbort.current = ac;
      const engine = await getEngine({ ...transport.engine, signal: ac.signal, onProgress: p => { if (id === gen.current) setProgress(p); } });
      if (id !== gen.current) {
        // Abandoned (disconnect or unmount) mid-boot: stop the VM unless a newer connect uses it.
        const newer = booting.current !== null && booting.current > id;
        if (!newer && session.current?.engine !== engine) void engine.stop().catch(() => {});
        return;
      }
      const detach = await transport.attach(engine, handle);
      if (id !== gen.current) { await detach().catch(() => {}); return; }
      const unwatch = transport.watchGone(handle, () => {
        unwatch();
        if (session.current?.detach === detach) { session.current = null; abort.current?.abort(); setConn('idle'); cbRef.current.onStatus(msgRef.current.deviceGone ?? ''); }
        void detach().catch(() => {});
      });
      session.current = { engine, detach, unwatch };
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
    bootAbort.current?.abort();
    abort.current?.abort();
    setConn('idle');
    await closeSession(false);
  };

  return { ok, conn, progress, connect, disconnect, session, abort };
}
