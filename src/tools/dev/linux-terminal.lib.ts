/** Copy and the installed-program list for the Linux Terminal (pure, unit-tested). */
import type { Lang } from '@/i18n/config';

/**
 * A short, human list of what the shared Linux image (gwt-1) has, curated by hand
 * from scripts/unkernel/packages.txt (not fetched at runtime). `pkg` is the Alpine
 * package it comes from, checked against packages.txt by the unit test; entries
 * without one come with the base Alpine system (BusyBox) or from pip (esptool).
 */
export const PROGRAMS: { name: string; pkg?: string }[] = [
  { name: 'BusyBox (sh, ls, cat, grep, sed, awk, vi, tar)' },
  { name: 'Python 3', pkg: 'python3' },
  { name: 'pandoc', pkg: 'pandoc-cli' },
  { name: 'Ghostscript (gs)', pkg: 'ghostscript' },
  { name: '7-Zip (7z)', pkg: '7zip' },
  { name: 'LibRaw tools', pkg: 'libraw-tools' },
  { name: 'fontTools', pkg: 'py3-fonttools' },
  { name: 'GnuPG (gpg)', pkg: 'gnupg' },
  { name: 'OpenSSL', pkg: 'openssl' },
  { name: 'ssh-keygen', pkg: 'openssh-keygen' },
  { name: 'avrdude', pkg: 'avrdude' },
  { name: 'esptool' },
  { name: 'adb, fastboot', pkg: 'android-tools' },
  { name: 'dfu-util', pkg: 'dfu-util' },
];

export interface TerminalCopy {
  noInternet: string;
  /** Printed in the terminal before the first prompt. */
  banner: string;
  /** Printed once in the terminal when a command fails for lack of internet. */
  offlineHint: string;
  programs: string;
  start: string;
  phase: Record<'kernel' | 'image' | 'boot', string>;
  terminal: string;
  toolbar: string;
  upload: string;
  uploadLabel: string;
  download: string;
  downloadLabel: string;
  reset: string;
  resetLabel: string;
  uploaded: (names: string) => string;
  noFiles: string;
  downloadOne: (name: string) => string;
  ended: string;
  failed: (reason: string) => string;
  hint: string;
}

export const TERMINAL_COPY: Record<Lang, TerminalCopy> = {
  en: {
    noInternet: 'No internet inside the terminal; the programs listed below are installed.',
    banner: 'No internet here: apk add, curl and wget to websites will not work. The installed programs are listed below the terminal.',
    offlineHint: 'This terminal has no internet, so apk cannot install packages and downloads fail. Use the installed programs listed below the terminal, or upload files into /mnt/io.',
    programs: 'Installed programs',
    start: 'Start Linux',
    phase: { kernel: 'Downloading Linux…', image: 'Loading the system…', boot: 'Booting…' },
    terminal: 'Linux terminal',
    toolbar: 'Terminal actions',
    upload: 'Upload',
    uploadLabel: 'Upload files into /mnt/io',
    download: 'Download',
    downloadLabel: 'Download a file from /mnt/io',
    reset: 'Reset',
    resetLabel: 'Reset: restart Linux and empty /mnt/io',
    uploaded: names => `Added to /mnt/io: ${names}`,
    noFiles: 'No files in /mnt/io yet.',
    downloadOne: name => `Download ${name}`,
    ended: 'The shell has exited. Press Reset to start again.',
    failed: reason => `Linux could not start: ${reason}`,
    hint: 'The shell starts in /mnt/io: files you upload appear there, and you can download anything saved there. Everything is cleared when you leave the page.',
  },
  id: {
    noInternet: 'Tidak ada internet di dalam terminal; program yang tercantum di bawah sudah terpasang.',
    banner: 'Tidak ada internet di sini: apk add, curl, dan wget ke situs web tidak akan berhasil. Program yang terpasang tercantum di bawah terminal.',
    offlineHint: 'Terminal ini tidak punya internet, jadi apk tidak bisa memasang paket dan unduhan gagal. Gunakan program terpasang yang tercantum di bawah terminal, atau unggah file ke /mnt/io.',
    programs: 'Program terpasang',
    start: 'Mulai Linux',
    phase: { kernel: 'Mengunduh Linux…', image: 'Memuat sistem…', boot: 'Menyalakan…' },
    terminal: 'Terminal Linux',
    toolbar: 'Aksi terminal',
    upload: 'Unggah',
    uploadLabel: 'Unggah file ke /mnt/io',
    download: 'Unduh',
    downloadLabel: 'Unduh file dari /mnt/io',
    reset: 'Reset',
    resetLabel: 'Reset: mulai ulang Linux dan kosongkan /mnt/io',
    uploaded: names => `Ditambahkan ke /mnt/io: ${names}`,
    noFiles: 'Belum ada file di /mnt/io.',
    downloadOne: name => `Unduh ${name}`,
    ended: 'Shell sudah keluar. Tekan Reset untuk memulai lagi.',
    failed: reason => `Linux gagal dimulai: ${reason}`,
    hint: 'Shell dimulai di /mnt/io: file yang Anda unggah muncul di sana, dan apa pun yang disimpan di sana bisa diunduh. Semuanya dihapus saat Anda meninggalkan halaman.',
  },
};

/** Boot progress as a percentage, or null when the phase has no known size. */
export function bootPercent(p: { loaded: number; total?: number }): number | null {
  return p.total ? Math.min(100, (p.loaded / p.total) * 100) : null;
}

/**
 * Whether terminal output shows a command failing for lack of internet: apk's DNS
 * errors and missing packages, the base image's curl stand-in (which tries apk), wget.
 */
export function needsOfflineHint(output: string): boolean {
  return /DNS: transient error|unable to select packages|needs the real curl|apk add curl failed|bad address '/.test(output);
}
