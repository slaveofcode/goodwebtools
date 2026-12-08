import { useDeviceEngine, type DeviceTransport } from './useDeviceEngine';
import type { SerialMessages, SerialCallbacks } from './useDeviceEngine';

interface UsbDeviceLike { vendorId?: number; productId?: number }
interface UsbNav extends EventTarget { requestDevice(o: { filters: object[] }): Promise<UsbDeviceLike> }
const usbNav = () => (typeof navigator !== 'undefined' ? (navigator as unknown as { usb?: UsbNav }).usb : undefined);

/** Vendor-specific interfaces with subclass 0x42: adb (protocol 1) and fastboot (protocol 3). */
export const ANDROID_USB_FILTERS = [{ classCode: 0xff, subclassCode: 0x42 }];

const usbTransport: DeviceTransport<UsbDeviceLike> = {
  available: () => !!usbNav(),
  request: () => usbNav()!.requestDevice({ filters: ANDROID_USB_FILTERS }),
  engine: { usb: true },
  attach: (engine, device) => engine.attachUsb(device),
  watchGone: (device, cb) => {
    const nav = usbNav();
    const onDisc = (e: Event) => { if ((e as Event & { device?: unknown }).device === device) cb(); };
    nav?.addEventListener('disconnect', onDisc);
    return () => nav?.removeEventListener('disconnect', onDisc);
  },
};

/** WebUSB lifecycle for the device tools: the device attaches to the guest's USB root hub. */
export function useUsbEngine(messages: SerialMessages, cb: SerialCallbacks) {
  const { ok, ...rest } = useDeviceEngine(usbTransport, messages, cb);
  return { usbOk: ok, ...rest };
}
