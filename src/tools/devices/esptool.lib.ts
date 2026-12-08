/** esptool argument building, log rendering and copy for the ESP32 / ESP8266 flasher (pure, unit-tested). */
import type { Lang } from '@/i18n/config';

/** The guest's first Web Serial port (unkernel: /dev/ttyACM0..3). */
export const ESP_PORT = '/dev/ttyACM0';
export const ESP_BAUDS = [115200, 230400, 460800, 921600];
export type EspAction = 'chip-id' | 'flash' | 'erase';

const OFFSET_RE = /^0x[0-9a-f]+$/i;

/** True for a hex flash offset with a 0x prefix (surrounding spaces allowed). */
export const isFlashOffset = (s: string) => OFFSET_RE.test(s.trim());

/**
 * Arguments for the guest's `esptool` (v5 dashed subcommands). Global options come
 * first, then the subcommand. `flash` appends `offset name` pairs; names must already
 * be safe (see safeName) and offsets must be `0x` hex.
 */
export function esptoolArgs(
  action: EspAction,
  opts: { baud: number; images?: { offset: string; name: string }[] },
): string[] {
  if (!Number.isInteger(opts.baud) || opts.baud <= 0) throw new Error('Bad baud rate');
  const base = ['--port', ESP_PORT, '--baud', String(opts.baud)];
  if (action === 'chip-id') return [...base, 'chip-id'];
  if (action === 'erase') return [...base, 'erase-flash'];
  const images = opts.images ?? [];
  if (images.length === 0) throw new Error('No firmware files');
  const pairs: string[] = [];
  for (const { offset, name } of images) {
    if (!OFFSET_RE.test(offset)) throw new Error('Bad flash offset');
    if (!name || name.startsWith('-')) throw new Error('Bad file name');
    pairs.push(offset, name);
  }
  return [...base, 'write-flash', ...pairs];
}

/** The log as a terminal would show it: a carriage return rewrites the line (progress bars). */
export function renderLog(raw: string): string {
  return raw.split('\n').map((l) => { const t = l.replace(/\r+$/, ''); return t.slice(t.lastIndexOf('\r') + 1); }).join('\n');
}

/** The chip name from esptool output ("Chip type: ESP32-D0WD-V3 (...)" or "Chip is ESP32-D0WD"), or null. */
export function chipFromLog(log: string): string | null {
  const m = /^Chip (?:type:|is)\s*(.+?)\s*$/m.exec(log);
  return m ? m[1] : null;
}

export interface EspCopy {
  intro: string; unsupportedBrowser: string; connect: string; disconnect: string; connected: string; connecting: string;
  notConnected: string; baud: string; baudHelp: string; chipInfo: string; erase: string; eraseAsk: string; eraseYes: string; eraseNo: string;
  firmware: string; drop: string; dropSub: string; offset: string; offsetHelp: string; remove: string; flash: string; flashHint: string;
  badOffset: string; needFiles: string; notBin: string;
  cancel: string; cancelled: string; cancelWarn: string; starting: string; downloading: (pct: number) => string; running: (what: string) => string;
  log: string; failed: string; detected: (chip: string) => string; flashed: string; erased: string; actionLabel: Record<EspAction, string>;
  portCancelled: string; connectFailed: string;
}

export const espCopy: Record<Lang, EspCopy> = {
  en: {
    intro: 'Flash firmware to an ESP32 or ESP8266 board over USB with the real esptool, running in a Linux system inside your browser tab. Your firmware files never leave your device.',
    unsupportedBrowser: 'This browser has no Web Serial, so it cannot talk to a board. Open this page in Chrome or Edge on a desktop computer.',
    connect: 'Connect board', disconnect: 'Disconnect', connected: 'Board connected.', connecting: 'Connecting…',
    notConnected: 'Connect a board first. Put it in download mode if it does not respond (hold BOOT, tap EN).',
    baud: 'Baud rate', baudHelp: 'Lower is slower but more reliable. Boards with native USB ignore it.',
    chipInfo: 'Read chip info', erase: 'Erase flash', eraseAsk: 'Erase everything on the chip? The board will have no firmware until you flash again.', eraseYes: 'Yes, erase', eraseNo: 'Keep my data',
    firmware: 'Firmware files', drop: 'Drop .bin files here', dropSub: 'Used on your device only — no upload.',
    offset: 'Flash offset', offsetHelp: 'One merged image: 0x0. Separate ESP32 files are usually bootloader 0x1000, partition table 0x8000, app 0x10000 (ESP32-S3 and C3 bootloaders start at 0x0).',
    remove: 'Remove', flash: 'Flash firmware', flashHint: 'Do not unplug the board while flashing.',
    badOffset: 'Each file needs an offset in hex, such as 0x1000.', needFiles: 'Add at least one .bin file to flash.', notBin: 'Only .bin firmware files can be flashed.',
    cancel: 'Cancel', cancelled: 'Cancelled.', cancelWarn: 'Cancelling a flash in progress can leave the board without working firmware; flash it again to recover.',
    starting: 'Starting Linux…', downloading: p => `Downloading the Linux system (first use only)… ${p}%`, running: w => `${w}…`,
    log: 'esptool output', failed: 'esptool reported an error.', detected: c => `Detected chip: ${c}`, flashed: 'Flashing finished.', erased: 'Flash erased.',
    actionLabel: { 'chip-id': 'Reading chip info', flash: 'Flashing', erase: 'Erasing flash' },
    portCancelled: 'No board was selected.', connectFailed: 'Could not connect to the board.',
  },
  id: {
    intro: 'Flash firmware ke board ESP32 atau ESP8266 lewat USB dengan esptool asli yang berjalan di sistem Linux di dalam tab browser Anda. File firmware Anda tidak pernah keluar dari perangkat.',
    unsupportedBrowser: 'Browser ini tidak punya Web Serial, jadi tidak bisa berkomunikasi dengan board. Buka halaman ini di Chrome atau Edge pada komputer desktop.',
    connect: 'Hubungkan board', disconnect: 'Putuskan', connected: 'Board terhubung.', connecting: 'Menghubungkan…',
    notConnected: 'Hubungkan board dulu. Masukkan ke mode unduh jika tidak merespons (tahan BOOT, tekan EN).',
    baud: 'Baud rate', baudHelp: 'Lebih rendah lebih lambat tetapi lebih andal. Board dengan USB native mengabaikannya.',
    chipInfo: 'Baca info chip', erase: 'Hapus flash', eraseAsk: 'Hapus semua isi chip? Board tidak punya firmware sampai Anda flash lagi.', eraseYes: 'Ya, hapus', eraseNo: 'Jangan hapus',
    firmware: 'File firmware', drop: 'Letakkan file .bin di sini', dropSub: 'Hanya dipakai di perangkat Anda — tanpa unggahan.',
    offset: 'Offset flash', offsetHelp: 'Satu image gabungan: 0x0. File ESP32 terpisah biasanya bootloader 0x1000, tabel partisi 0x8000, aplikasi 0x10000 (bootloader ESP32-S3 dan C3 mulai di 0x0).',
    remove: 'Hapus', flash: 'Flash firmware', flashHint: 'Jangan cabut board selama proses flash.',
    badOffset: 'Setiap file butuh offset heksadesimal, misalnya 0x1000.', needFiles: 'Tambahkan minimal satu file .bin untuk di-flash.', notBin: 'Hanya file firmware .bin yang bisa di-flash.',
    cancel: 'Batal', cancelled: 'Dibatalkan.', cancelWarn: 'Membatalkan flash yang sedang berjalan bisa membuat board tanpa firmware yang berfungsi; flash ulang untuk memulihkannya.',
    starting: 'Menyalakan Linux…', downloading: p => `Mengunduh sistem Linux (hanya pemakaian pertama)… ${p}%`, running: w => `${w}…`,
    log: 'Keluaran esptool', failed: 'esptool melaporkan kesalahan.', detected: c => `Chip terdeteksi: ${c}`, flashed: 'Flash selesai.', erased: 'Flash terhapus.',
    actionLabel: { 'chip-id': 'Membaca info chip', flash: 'Mem-flash', erase: 'Menghapus flash' },
    portCancelled: 'Tidak ada board yang dipilih.', connectFailed: 'Tidak bisa terhubung ke board.',
  },
};
