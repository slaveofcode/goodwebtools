/** adb / fastboot command building and copy for the Android tool (pure, unit-tested). */
import type { Lang } from '@/i18n/config';

export { renderLog } from './esptool.lib';

export type AdbAction = 'devices' | 'install' | 'model' | 'bootloader' | 'fastboot-devices' | 'fastboot-reboot';
export const ADB_ACTIONS: AdbAction[] = ['devices', 'install', 'model', 'bootloader', 'fastboot-devices', 'fastboot-reboot'];

/** Actions after which the phone drops off USB and comes back as a different device. */
export const REBOOTS: ReadonlySet<AdbAction> = new Set(['bootloader', 'fastboot-reboot']);

/** Only plain file names: `[\w.-]`, no leading `-`, so adb never reads the name as an option. */
const NAME_RE = /^(?!-)[\w.-]+$/;

export const isApkFile = (name: string) => /\.apk$/i.test(name);

/** The guest program and argv for an action. `apkName` (already safeName'd) is required for `install`. */
export function adbCommand(action: AdbAction, apkName?: string): { cmd: 'adb' | 'fastboot'; args: string[] } {
  switch (action) {
    case 'devices': return { cmd: 'adb', args: ['devices'] };
    case 'model': return { cmd: 'adb', args: ['shell', 'getprop', 'ro.product.model'] };
    case 'bootloader': return { cmd: 'adb', args: ['reboot', 'bootloader'] };
    case 'fastboot-devices': return { cmd: 'fastboot', args: ['devices'] };
    case 'fastboot-reboot': return { cmd: 'fastboot', args: ['reboot'] };
    case 'install':
      if (!apkName || !NAME_RE.test(apkName)) throw new Error('Bad file name');
      return { cmd: 'adb', args: ['install', apkName] };
    default: throw new Error('Unknown action');
  }
}

/** What `adb devices` output says: a device waiting for the on-phone prompt, no device, or fine. */
export function deviceHint(out: string): 'unauthorized' | 'none' | null {
  const rows = out.split('\n').map(l => l.trim()).filter(l => l && !/^List of devices/i.test(l) && !l.startsWith('*'));
  if (rows.length === 0) return 'none';
  if (rows.some(r => /\bunauthorized$/.test(r))) return 'unauthorized';
  return null;
}

export interface AdbCopy {
  intro: string; unsupportedBrowser: string; connect: string; disconnect: string; connected: string; connecting: string;
  notConnected: string; serverWarning: string; prepare: string; deviceGone: string; rebooting: string;
  actions: string; labels: Record<Exclude<AdbAction, 'install'>, string>; install: string;
  apk: string; drop: string; dropSub: string; remove: string; needFile: string; notApk: string;
  needConnect: string; hintUnauthorized: string; hintNone: string;
  cancel: string; cancelled: string; starting: string; downloading: (pct: number) => string; running: string;
  log: string; failed: string; done: string; portCancelled: string; connectFailed: string;
}

export const adbCopy: Record<Lang, AdbCopy> = {
  en: {
    intro: 'Run adb and fastboot against an Android phone over USB, using the real Android tools in a Linux system inside your browser tab. Your files and phone data never leave your device.',
    unsupportedBrowser: 'This browser has no WebUSB, so it cannot talk to a phone. Open this page in Chrome or Edge on a desktop computer.',
    connect: 'Connect phone', disconnect: 'Disconnect', connected: 'Phone connected.', connecting: 'Connecting…',
    notConnected: 'Plug in the phone, then connect it and choose it in the browser prompt.',
    serverWarning: 'Only one program can use the phone at a time. If connecting fails, close any adb server on your computer first (run "adb kill-server" or quit Android Studio), then try again.',
    prepare: 'For adb, turn on Developer options and USB debugging on the phone, and accept the "Allow USB debugging?" prompt when it appears. For fastboot, the phone must be in bootloader mode.',
    deviceGone: 'The phone disconnected. After a reboot it comes back as a new USB device, so press Connect phone again.',
    rebooting: 'Reboot command sent. The phone will disconnect and come back; press Connect phone again when it does.',
    actions: 'Actions',
    labels: { devices: 'adb devices', model: 'Read phone model', bootloader: 'Reboot to bootloader', 'fastboot-devices': 'fastboot devices', 'fastboot-reboot': 'fastboot reboot' },
    install: 'Install APK',
    apk: 'APK to install', drop: 'Drop an .apk file here', dropSub: 'Used on your device only — no upload.',
    remove: 'Remove', needFile: 'Add an .apk file to install.', notApk: 'Only .apk files can be installed.',
    needConnect: 'Connect a phone to use these.',
    hintUnauthorized: 'The phone is waiting for you. Unlock it and accept the "Allow USB debugging?" prompt, then run this again.',
    hintNone: 'No device found. Check that USB debugging is on, the cable carries data, and no other adb server is using the phone.',
    cancel: 'Cancel', cancelled: 'Cancelled.', starting: 'Starting Linux…', downloading: p => `Downloading the Linux system (first use only)… ${p}%`, running: 'Running…',
    log: 'Output', failed: 'The command reported an error.', done: 'Done.',
    portCancelled: 'No phone was selected.', connectFailed: 'Could not connect to the phone.',
  },
  id: {
    intro: 'Jalankan adb dan fastboot pada ponsel Android lewat USB, memakai program Android asli di sistem Linux di dalam tab browser Anda. File dan data ponsel Anda tidak pernah keluar dari perangkat.',
    unsupportedBrowser: 'Browser ini tidak punya WebUSB, jadi tidak bisa berkomunikasi dengan ponsel. Buka halaman ini di Chrome atau Edge pada komputer desktop.',
    connect: 'Hubungkan ponsel', disconnect: 'Putuskan', connected: 'Ponsel terhubung.', connecting: 'Menghubungkan…',
    notConnected: 'Colokkan ponsel, lalu hubungkan dan pilih di jendela browser.',
    serverWarning: 'Hanya satu program yang bisa memakai ponsel dalam satu waktu. Jika koneksi gagal, tutup dulu server adb di komputer Anda (jalankan "adb kill-server" atau tutup Android Studio), lalu coba lagi.',
    prepare: 'Untuk adb, aktifkan Opsi pengembang dan Debugging USB di ponsel, lalu setujui permintaan "Izinkan debugging USB?" saat muncul. Untuk fastboot, ponsel harus berada di mode bootloader.',
    deviceGone: 'Ponsel terputus. Setelah reboot, ponsel muncul kembali sebagai perangkat USB baru, jadi tekan Hubungkan ponsel lagi.',
    rebooting: 'Perintah reboot terkirim. Ponsel akan terputus lalu muncul kembali; tekan Hubungkan ponsel lagi setelah itu.',
    actions: 'Aksi',
    labels: { devices: 'adb devices', model: 'Baca model ponsel', bootloader: 'Reboot ke bootloader', 'fastboot-devices': 'fastboot devices', 'fastboot-reboot': 'fastboot reboot' },
    install: 'Pasang APK',
    apk: 'APK yang dipasang', drop: 'Letakkan file .apk di sini', dropSub: 'Hanya dipakai di perangkat Anda — tanpa unggahan.',
    remove: 'Hapus', needFile: 'Tambahkan file .apk untuk dipasang.', notApk: 'Hanya file .apk yang bisa dipasang.',
    needConnect: 'Hubungkan ponsel untuk memakai aksi ini.',
    hintUnauthorized: 'Ponsel menunggu Anda. Buka kunci ponsel dan setujui permintaan "Izinkan debugging USB?", lalu jalankan lagi.',
    hintNone: 'Perangkat tidak ditemukan. Pastikan debugging USB aktif, kabel mendukung data, dan tidak ada server adb lain yang memakai ponsel.',
    cancel: 'Batal', cancelled: 'Dibatalkan.', starting: 'Menyalakan Linux…', downloading: p => `Mengunduh sistem Linux (hanya pemakaian pertama)… ${p}%`, running: 'Menjalankan…',
    log: 'Keluaran', failed: 'Perintah melaporkan kesalahan.', done: 'Selesai.',
    portCancelled: 'Tidak ada ponsel yang dipilih.', connectFailed: 'Tidak bisa terhubung ke ponsel.',
  },
};
