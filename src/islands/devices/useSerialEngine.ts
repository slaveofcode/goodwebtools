import { useDeviceEngine, type DeviceTransport } from './useDeviceEngine';
export type { SerialConn, SerialMessages, SerialCallbacks } from './useDeviceEngine';
import type { SerialMessages, SerialCallbacks } from './useDeviceEngine';

interface SerialPortLike { addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void }
const serialNav = () => (typeof navigator !== 'undefined' ? (navigator as unknown as { serial?: { requestPort(): Promise<SerialPortLike> } }).serial : undefined);

const serialTransport: DeviceTransport<SerialPortLike> = {
  available: () => !!serialNav(),
  request: () => serialNav()!.requestPort(),
  engine: { serial: true },
  attach: (engine, port) => engine.attachSerial(port),
  watchGone: (port, cb) => {
    port.addEventListener?.('disconnect', cb);
    return () => port.removeEventListener?.('disconnect', cb);
  },
};

/** Web Serial lifecycle for the device tools: the port attaches in the guest as /dev/ttyACM0. */
export function useSerialEngine(messages: SerialMessages, cb: SerialCallbacks) {
  const { ok, ...rest } = useDeviceEngine(serialTransport, messages, cb);
  return { serialOk: ok, ...rest };
}
