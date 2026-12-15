/** Copy and the installed-program list for the Linux Terminal (pure, unit-tested). */
import type { Lang } from '@/i18n/config';
import type { EngineProfile } from '@/services/unkernel/engine.lib';

/** The terminal's network: none, the package relay (allowlisted hosts), or any public website. */
export type TerminalNetwork = 'off' | 'packages' | 'web';
export const NETWORKS: readonly TerminalNetwork[] = ['off', 'packages', 'web'];
export const DEFAULT_NETWORK: TerminalNetwork = 'packages';
export const NETWORK_STORAGE_KEY = 'gwt:linux-terminal:network';

/** The engine profile that boots Linux with this network. */
export function networkProfile(n: TerminalNetwork): EngineProfile {
  return n === 'off' ? 'default' : n === 'packages' ? 'net-pkg' : 'net-web';
}

/** The network to start with from a stored value: Off or Package sources; Open web is chosen afresh every visit. */
export function storedNetwork(v: string | null): TerminalNetwork {
  return v === 'off' ? 'off' : 'packages';
}

/** How the terminal is drawn: xterm.js (default) or Ghostty's emulator compiled to WebAssembly (ghostty-web). */
export type TerminalRenderer = 'xterm' | 'ghostty';
export const RENDERERS: readonly TerminalRenderer[] = ['xterm', 'ghostty'];
export const RENDERER_STORAGE_KEY = 'gwt:linux-terminal:renderer';

export function storedRenderer(v: string | null): TerminalRenderer {
  return v === 'ghostty' ? 'ghostty' : 'xterm';
}

export type PackageSourceId = 'edge' | 'testing' | 'pip' | 'npm' | 'edit';

/**
 * One-click setups typed into the shell (as root). Alpine edge and testing are added as
 * tagged repositories, so `apk add name@edge` picks from them and nothing else changes.
 */
export const PACKAGE_SOURCES: { id: PackageSourceId; command: string }[] = [
  { id: 'edge', command: "printf '%s\\n' '@edge https://dl-cdn.alpinelinux.org/alpine/edge/main' '@edge https://dl-cdn.alpinelinux.org/alpine/edge/community' >> /etc/apk/repositories && apk update" },
  { id: 'testing', command: "echo '@testing https://dl-cdn.alpinelinux.org/alpine/edge/testing' >> /etc/apk/repositories && apk update" },
  { id: 'pip', command: 'apk add py3-pip && pip config set global.break-system-packages true' },
  { id: 'npm', command: 'apk add nodejs npm && npm config set registry http://registry.npmjs.org.pkg.gwt/' },
  { id: 'edit', command: 'vi /etc/apk/repositories' },
];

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

export interface NetworkCopy {
  label: string;
  /** Shown above the terminal. */
  notice: string;
  /** Printed in the terminal before the first prompt. */
  banner: string;
}

export interface TerminalCopy {
  /** The Off notice (kept as its own field: tests and the page quote it). */
  noInternet: string;
  network: string;
  net: Record<TerminalNetwork, NetworkCopy>;
  webWarning: string;
  /** Printed once when the package relay refuses a host. */
  blockedHint: string;
  /** Printed once when Open web cannot reach a host (private, or on Cloudflare's network). */
  webBlockedHint: string;
  sources: string;
  sourcesHelp: string;
  renderer: string;
  rendererName: Record<TerminalRenderer, string>;
  rendererHelp: string;
  source: Record<PackageSourceId, string>;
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
    network: 'Network',
    net: {
      off: { label: 'Off', notice: 'No internet inside the terminal; the programs listed below are installed.', banner: 'No internet here: apk add, curl and wget to websites will not work. The installed programs are listed below the terminal.' },
      packages: { label: 'Package sources', notice: 'Package sources: apk update, apk add, pip and npm work, along with GitHub and the main language registries. Other websites are blocked. The shell runs as root.', banner: 'Package sources are on: try apk update, then apk add <name>. Other websites are blocked; choose Network: Open web to reach them.' },
      web: { label: 'Open web', notice: 'Open web: Linux can reach any public website on ports 80 and 443. The shell runs as root.', banner: 'Open web is on: curl, wget and apk can reach any public website (ports 80 and 443).' },
    },
    webWarning: 'Traffic goes through goodwebtools.com, up to 512 MB per session. Private and local addresses stay blocked. Don\'t type passwords or keys you care about into scripts from sites you don\'t trust.',
    blockedHint: 'That site is outside the package sources. Choose Network: Open web above the terminal to reach any website.',
    renderer: 'Renderer',
    rendererName: { xterm: 'Standard', ghostty: 'Ghostty (beta)' },
    rendererHelp: 'Ghostty draws the terminal with the emulator from the Ghostty app, compiled to WebAssembly: better with wide characters, emoji and complex scripts. Screen readers work better with Standard. Switching restarts Linux.',
    webBlockedHint: 'That connection was refused. Open web cannot reach private or local addresses, or sites hosted on Cloudflare (the relay runs on Cloudflare Workers, which cannot connect back into Cloudflare).',
    sources: 'Package sources',
    sourcesHelp: 'Each button types a setup command into the shell. Edge and testing are tagged: install from them with apk add name@edge or name@testing.',
    source: { edge: 'Add Alpine edge', testing: 'Add Alpine testing', pip: 'Set up pip', npm: 'Set up npm', edit: 'Edit repositories' },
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
    network: 'Jaringan',
    net: {
      off: { label: 'Mati', notice: 'Tidak ada internet di dalam terminal; program yang tercantum di bawah sudah terpasang.', banner: 'Tidak ada internet di sini: apk add, curl, dan wget ke situs web tidak akan berhasil. Program yang terpasang tercantum di bawah terminal.' },
      packages: { label: 'Sumber paket', notice: 'Sumber paket: apk update, apk add, pip, dan npm berfungsi, begitu juga GitHub dan registri bahasa pemrograman utama. Situs web lain diblokir. Shell berjalan sebagai root.', banner: 'Sumber paket aktif: coba apk update, lalu apk add <nama>. Situs web lain diblokir; pilih Jaringan: Web terbuka untuk menjangkaunya.' },
      web: { label: 'Web terbuka', notice: 'Web terbuka: Linux bisa menjangkau situs web publik mana pun di port 80 dan 443. Shell berjalan sebagai root.', banner: 'Web terbuka aktif: curl, wget, dan apk bisa menjangkau situs web publik mana pun (port 80 dan 443).' },
    },
    webWarning: 'Lalu lintas melewati goodwebtools.com, maksimal 512 MB per sesi. Alamat privat dan lokal tetap diblokir. Jangan mengetik kata sandi atau kunci penting ke skrip dari situs yang tidak Anda percayai.',
    blockedHint: 'Situs itu berada di luar sumber paket. Pilih Jaringan: Web terbuka di atas terminal untuk menjangkau situs web mana pun.',
    renderer: 'Tampilan',
    rendererName: { xterm: 'Standar', ghostty: 'Ghostty (beta)' },
    rendererHelp: 'Ghostty menggambar terminal dengan emulator dari aplikasi Ghostty yang dikompilasi ke WebAssembly: lebih baik untuk karakter lebar, emoji, dan aksara kompleks. Pembaca layar bekerja lebih baik dengan Standar. Mengganti tampilan akan memulai ulang Linux.',
    webBlockedHint: 'Koneksi itu ditolak. Web terbuka tidak bisa menjangkau alamat privat atau lokal, atau situs yang di-hosting di Cloudflare (relay berjalan di Cloudflare Workers, yang tidak bisa terhubung kembali ke Cloudflare).',
    sources: 'Sumber paket',
    sourcesHelp: 'Setiap tombol mengetik perintah penyiapan ke shell. Edge dan testing diberi tag: pasang dari sana dengan apk add nama@edge atau nama@testing.',
    source: { edge: 'Tambah Alpine edge', testing: 'Tambah Alpine testing', pip: 'Siapkan pip', npm: 'Siapkan npm', edit: 'Ubah repositori' },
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

/** Whether output shows the package relay refusing a host (it resets the connection). */
export function needsBlockedHint(output: string): boolean {
  return /Connection reset by peer/.test(output);
}
