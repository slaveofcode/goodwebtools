import type { Lang } from '@/i18n/config';

export interface UnkernelCopy {
  label: string;
  help: string;
  /** `{mb}` is replaced; the sentence is dropped when the size is unknown. */
  info: (mb?: number) => string;
  unsupported: (reason: string) => string;
  /** Shown with the unsupported reason. */
  supportedBrowsers: string;
  chromiumSerial: string;
  chromiumUsb: string;
  /** Label of the first-use download bar. */
  downloading: string;
  /** Shown while the Linux system starts. */
  booting: string;
  /** Link text to the licence notices page. */
  licences: string;
}

export const COPY: Record<Lang, UnkernelCopy> = {
  en: {
    label: 'Use the Linux engine (unkernel beta)',
    help: 'Runs the real Linux tool in your browser. Turn off to use the built-in engine.',
    info: mb =>
      `Beta: this tool runs a real Linux system in your browser (unkernel). ${
        mb ? `The first use downloads about ${mb} MB, then it's cached. ` : ''
      }Your files never leave your device.`,
    unsupported: reason => `Your browser can't run this: ${reason}`,
    supportedBrowsers: 'It works in Chrome or Edge 137+, Firefox 153+ and Safari 27+.',
    chromiumSerial: 'Needs a Chromium browser (Chrome or Edge) on desktop for Web Serial.',
    chromiumUsb: 'Needs a Chromium browser (Chrome or Edge) on desktop for WebUSB.',
    downloading: 'Downloading the Linux engine',
    booting: 'Starting the Linux engine…',
    licences: 'Licences and source code',
  },
  id: {
    label: 'Pakai mesin Linux (unkernel beta)',
    help: 'Menjalankan tool Linux asli di browser Anda. Matikan untuk memakai mesin bawaan.',
    info: mb =>
      `Beta: tool ini menjalankan sistem Linux sungguhan di browser Anda (unkernel). ${
        mb ? `Pemakaian pertama mengunduh sekitar ${mb} MB, lalu disimpan di cache. ` : ''
      }File Anda tidak pernah keluar dari perangkat.`,
    unsupported: reason => `Browser Anda tidak dapat menjalankannya: ${reason}`,
    supportedBrowsers: 'Bisa dipakai di Chrome atau Edge 137+, Firefox 153+, dan Safari 27+.',
    chromiumSerial: 'Butuh browser Chromium (Chrome atau Edge) di desktop untuk Web Serial.',
    chromiumUsb: 'Butuh browser Chromium (Chrome atau Edge) di desktop untuk WebUSB.',
    downloading: 'Mengunduh mesin Linux',
    booting: 'Menyalakan mesin Linux…',
    licences: 'Lisensi dan kode sumber',
  },
};

export function sizeFor(table: Record<string, number>, toolId: string): number | undefined {
  const v = table[toolId];
  return typeof v === 'number' && v > 0 ? Math.max(1, Math.round(v)) : undefined;
}

/** The licence notices page for the Linux engine (EN or ID). */
export function licencesHref(lang: Lang): string {
  return lang === 'id' ? '/id/licenses/unkernel/' : '/licenses/unkernel/';
}
