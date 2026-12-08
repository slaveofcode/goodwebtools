/** avrdude argument building and copy for the Arduino .hex uploader (pure, unit-tested). */
import type { Lang } from '@/i18n/config';
import { ESP_PORT } from './esptool.lib';

export { renderLog } from './esptool.lib';

export type BoardId = 'uno' | 'nano' | 'nano-old' | 'mega' | 'leonardo';
export interface Board { part: string; programmer: string; baud: number }

export const BOARDS: Record<BoardId, Board> = {
  uno: { part: 'atmega328p', programmer: 'arduino', baud: 115200 },
  nano: { part: 'atmega328p', programmer: 'arduino', baud: 115200 },
  'nano-old': { part: 'atmega328p', programmer: 'arduino', baud: 57600 },
  mega: { part: 'atmega2560', programmer: 'wiring', baud: 115200 },
  leonardo: { part: 'atmega32u4', programmer: 'avr109', baud: 57600 },
};
export const BOARD_IDS = Object.keys(BOARDS) as BoardId[];

/** Same guest device the serial port attaches as. */
export const AVR_PORT = ESP_PORT;

/** Only plain file names are allowed in the -U memop: `[\w.-]`, no leading `-`, so no `:` or `,` can split it. */
const NAME_RE = /^(?!-)[\w.-]+$/;

export const isHexFile = (name: string) => /\.hex$/i.test(name);

/** argv for avrdude: flash `hexName` (already safeName'd) to `board`. Baud is a string (argv). */
export function avrdudeArgs(board: BoardId, hexName: string): string[] {
  const b = BOARDS[board];
  if (!b || !Object.prototype.hasOwnProperty.call(BOARDS, board)) throw new Error('Unknown board');
  if (!NAME_RE.test(hexName)) throw new Error('Bad file name');
  return ['-p', b.part, '-c', b.programmer, '-P', AVR_PORT, '-b', String(b.baud), '-D', '-U', `flash:w:${hexName}:i`];
}

export interface AvrCopy {
  intro: string; unsupportedBrowser: string; connect: string; disconnect: string; connected: string; connecting: string;
  notConnected: string; board: string; boards: Record<BoardId, string>; leonardoNote: string;
  sketch: string; drop: string; dropSub: string; hexHelp: string; remove: string; upload: string; needFile: string; notHex: string; uploadHint: string;
  cancel: string; cancelled: string; starting: string; downloading: (pct: number) => string; running: string;
  log: string; failed: string; uploaded: string; portCancelled: string; connectFailed: string;
}

export const avrdudeCopy: Record<Lang, AvrCopy> = {
  en: {
    intro: 'Upload a compiled Arduino sketch (.hex) to a board over USB with the real avrdude, running in a Linux system inside your browser tab. Your sketch never leaves your device.',
    unsupportedBrowser: 'This browser has no Web Serial, so it cannot talk to a board. Open this page in Chrome or Edge on a desktop computer.',
    connect: 'Connect board', disconnect: 'Disconnect', connected: 'Board connected.', connecting: 'Connecting…',
    notConnected: 'Pick your board below, then connect it and choose its serial port.',
    board: 'Board',
    boards: { uno: 'Arduino Uno', nano: 'Arduino Nano (new bootloader)', 'nano-old': 'Arduino Nano (old bootloader)', mega: 'Arduino Mega 2560', leonardo: 'Arduino Leonardo / Micro' },
    leonardoNote: 'Leonardo and Micro: press the reset button twice quickly just before you press Upload sketch, so the bootloader is listening. It stays active for only a few seconds.',
    sketch: 'Sketch (.hex)', drop: 'Drop a .hex file here', dropSub: 'Used on your device only — no upload.',
    hexHelp: 'You need the compiled .hex, not the .ino. In the Arduino IDE choose Sketch → Export Compiled Binary; the .hex appears in the sketch folder. Use the one without "with_bootloader" in its name.',
    remove: 'Remove', upload: 'Upload sketch', needFile: 'Add a .hex file to upload.', notHex: 'Only .hex files can be uploaded. Export one from the Arduino IDE with Sketch → Export Compiled Binary.',
    uploadHint: 'Do not unplug the board while uploading.',
    cancel: 'Cancel', cancelled: 'Cancelled.', starting: 'Starting Linux…', downloading: p => `Downloading the Linux system (first use only)… ${p}%`, running: 'Uploading…',
    log: 'avrdude output', failed: 'avrdude reported an error.', uploaded: 'Upload finished.',
    portCancelled: 'No board was selected.', connectFailed: 'Could not connect to the board.',
  },
  id: {
    intro: 'Unggah sketch Arduino yang sudah dikompilasi (.hex) ke board lewat USB dengan avrdude asli yang berjalan di sistem Linux di dalam tab browser Anda. Sketch Anda tidak pernah keluar dari perangkat.',
    unsupportedBrowser: 'Browser ini tidak punya Web Serial, jadi tidak bisa berkomunikasi dengan board. Buka halaman ini di Chrome atau Edge pada komputer desktop.',
    connect: 'Hubungkan board', disconnect: 'Putuskan', connected: 'Board terhubung.', connecting: 'Menghubungkan…',
    notConnected: 'Pilih board Anda di bawah, lalu hubungkan dan pilih port serialnya.',
    board: 'Board',
    boards: { uno: 'Arduino Uno', nano: 'Arduino Nano (bootloader baru)', 'nano-old': 'Arduino Nano (bootloader lama)', mega: 'Arduino Mega 2560', leonardo: 'Arduino Leonardo / Micro' },
    leonardoNote: 'Leonardo dan Micro: tekan tombol reset dua kali dengan cepat tepat sebelum menekan Unggah sketch, supaya bootloader siap menerima. Bootloader hanya aktif beberapa detik.',
    sketch: 'Sketch (.hex)', drop: 'Letakkan file .hex di sini', dropSub: 'Hanya dipakai di perangkat Anda — tanpa unggahan.',
    hexHelp: 'Anda butuh file .hex hasil kompilasi, bukan .ino. Di Arduino IDE pilih Sketch → Export Compiled Binary; file .hex muncul di folder sketch. Pakai yang namanya tanpa "with_bootloader".',
    remove: 'Hapus', upload: 'Unggah sketch', needFile: 'Tambahkan file .hex untuk diunggah.', notHex: 'Hanya file .hex yang bisa diunggah. Ekspor dari Arduino IDE lewat Sketch → Export Compiled Binary.',
    uploadHint: 'Jangan cabut board selama proses unggah.',
    cancel: 'Batal', cancelled: 'Dibatalkan.', starting: 'Menyalakan Linux…', downloading: p => `Mengunduh sistem Linux (hanya pemakaian pertama)… ${p}%`, running: 'Mengunggah…',
    log: 'Keluaran avrdude', failed: 'avrdude melaporkan kesalahan.', uploaded: 'Unggah selesai.',
    portCancelled: 'Tidak ada board yang dipilih.', connectFailed: 'Tidak bisa terhubung ke board.',
  },
};
