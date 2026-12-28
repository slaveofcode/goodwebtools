import {
  FileText, Image, Film, Music, FileType, Sheet, Contact2 as IdCard, Type, Braces, FolderArchive,
  Calculator, MonitorCheck, CircleDot, Send, PenLine, Map as MapIcon, Gamepad2, Timer,
  type LucideIcon,
} from 'lucide-react';
import type { Category } from '@/types/tool';
import type { Lang } from '@/i18n/config';

/**
 * The homepage's "what do you have?" layer. Each object (a PDF, a photo, a KTP…)
 * and each task tile maps to plain-word groups of actions, each action pointing at
 * a tool. Hand-picked on purpose: tool categories stay as they are. A tool may sit
 * under several objects. objects.test.ts fails when a tool is left out.
 */
export type L10n = { en: string; id: string };

export interface ObjectAction {
  tool: string;
  label: L10n;
  /** True when this tool's main input is this object (so a dropped file can go straight in). */
  takesFile: boolean;
}

export interface ObjectGroup {
  id: string;
  title: L10n;
  actions: ObjectAction[];
}

export interface ObjectDef {
  slug: string;
  kind: 'object' | 'task';
  name: L10n;
  hint: L10n;
  question: L10n;
  seoTitle: L10n;
  seoDescription: L10n;
  icon: LucideIcon;
  /** Tailwind background class for the tile icon. */
  color: string;
  /** Matching category hub, for the cross-link from /category/<slug>. */
  category?: Category;
  groups: ObjectGroup[];
}

export function l10n(v: L10n, lang: Lang): string {
  return lang === 'id' ? v.id : v.en;
}

const a = (tool: string, en: string, id: string, takesFile = true): ObjectAction => ({ tool, label: { en, id }, takesFile });
const g = (id: string, en: string, idTitle: string, actions: ObjectAction[]): ObjectGroup => ({ id, title: { en, id: idTitle }, actions });

export const objects: ObjectDef[] = [
  {
    slug: 'pdf', kind: 'object', icon: FileText, color: 'bg-red-500', category: 'PDF',
    name: { en: 'PDF', id: 'PDF' },
    hint: { en: 'Compress, split, sign…', id: 'Perkecil, pisah, tanda tangan…' },
    question: { en: 'What do you want to do with your PDF?', id: 'Mau diapakan PDF Anda?' },
    seoTitle: { en: 'What to do with a PDF: compress, split, sign and more', id: 'Apa yang bisa dilakukan dengan PDF: perkecil, pisah, tanda tangan' },
    seoDescription: {
      en: 'Pick what you need to do with your PDF — make it smaller, split or merge pages, sign, redact, convert or lock it. Free, private, and nothing is uploaded.',
      id: 'Pilih yang ingin Anda lakukan dengan PDF — perkecil, pisah atau gabung halaman, tanda tangan, sensor, konversi, atau kunci. Gratis, privat, tanpa unggahan.',
    },
    groups: [
      g('smaller', 'Make it smaller / fix it', 'Perkecil / perbaiki', [
        a('pdf-compress', 'Compress (make the file smaller)', 'Kompres (perkecil ukuran berkas)'),
        a('pdf-repair', 'Repair a broken PDF', 'Perbaiki PDF yang rusak'),
        a('pdf-to-pdfa', 'Convert to PDF/A for archiving', 'Ubah ke PDF/A untuk arsip'),
      ]),
      g('pages', 'Pages', 'Halaman', [
        a('pdf-split', 'Split', 'Pisah'),
        a('pdf-merge', 'Merge PDFs', 'Gabung PDF'),
        a('pdf-organize', 'Reorder pages', 'Atur ulang halaman'),
        a('pdf-delete', 'Delete pages', 'Hapus halaman'),
        a('pdf-rotate', 'Rotate', 'Putar'),
        a('pdf-crop', 'Crop pages / cut margins', 'Potong halaman / margin'),
        a('pdf-booklet', 'Print as a booklet', 'Cetak sebagai buklet'),
      ]),
      g('edit', 'Edit & sign', 'Edit & tanda tangan', [
        a('pdf-edit', 'Add text, images & drawings', 'Tambah teks, gambar & coretan'),
        a('pdf-sign', 'Sign', 'Tanda tangan'),
        a('pdf-fill', 'Fill in a form', 'Isi formulir'),
        a('pdf-redact', 'Redact (black out text)', 'Sensor (hitamkan teks)'),
        a('pdf-watermark', 'Add a watermark', 'Tambah watermark'),
        a('pdf-page-numbers', 'Add page numbers', 'Tambah nomor halaman'),
        a('pdf-compare', 'Compare two versions', 'Bandingkan dua versi', false),
      ]),
      g('into', 'Turn it into…', 'Ubah menjadi…', [
        a('pdf-ocr', 'Searchable PDF (read a scan)', 'PDF bisa dicari (baca hasil scan)'),
        a('pdf-to-docx', 'Word (.docx)', 'Word (.docx)'),
        a('pdf-to-pptx', 'PowerPoint (.pptx)', 'PowerPoint (.pptx)'),
        a('pdf-to-text', 'Plain text (.txt)', 'Teks biasa (.txt)'),
        a('pdf-to-image', 'Images', 'Gambar'),
        a('pdf-to-excel', 'Excel', 'Excel'),
        a('pdf-extract-images', 'Pull out the images inside', 'Ambil gambar di dalamnya'),
      ]),
      g('from', 'Make a PDF from…', 'Buat PDF dari…', [
        a('images-to-pdf', 'Images', 'Gambar', false),
        a('docx-to-pdf', 'Word', 'Word', false),
        a('excel-to-pdf', 'Excel', 'Excel', false),
        a('html-to-pdf', 'HTML', 'HTML', false),
        a('pptx-to-pdf', 'PowerPoint', 'PowerPoint', false),
        a('epub-to-pdf', 'E-book (EPUB)', 'E-book (EPUB)', false),
      ]),
      g('privacy', 'Privacy & lock', 'Privasi & kunci', [
        a('pdf-protect', 'Add a password', 'Tambah kata sandi'),
        a('pdf-unlock', 'Remove a password', 'Hapus kata sandi'),
        a('pdf-scrub-metadata', 'Remove hidden info', 'Hapus info tersembunyi'),
      ]),
    ],
  },
  {
    slug: 'image', kind: 'object', icon: Image, color: 'bg-green-500', category: 'Image',
    name: { en: 'Image / photo', id: 'Gambar / foto' },
    hint: { en: 'Resize, remove background…', id: 'Ubah ukuran, hapus latar…' },
    question: { en: 'What do you want to do with your image?', id: 'Mau diapakan gambar Anda?' },
    seoTitle: { en: 'What to do with a photo: resize, compress, remove background', id: 'Apa yang bisa dilakukan dengan foto: ubah ukuran, kompres, hapus latar' },
    seoDescription: {
      en: 'Pick what you need to do with your image — make it smaller, crop, remove the background, blur faces, convert HEIC or read the text in it. Private and free.',
      id: 'Pilih yang ingin Anda lakukan dengan gambar — perkecil, potong, hapus latar, buramkan wajah, konversi HEIC, atau baca teksnya. Privat dan gratis.',
    },
    groups: [
      g('smaller', 'Make it smaller / resize', 'Perkecil / ubah ukuran', [
        a('image-compress', 'Compress', 'Kompres'),
        a('compress-to-size', 'Shrink to an exact size (e.g. under 200 KB)', 'Perkecil ke ukuran tertentu (mis. di bawah 200 KB)'),
        a('image-resize', 'Resize', 'Ubah ukuran'),
        a('dpi-changer', 'Change the DPI for printing', 'Ubah DPI untuk cetak'),
        a('gif-editor', 'Compress or edit a GIF', 'Kompres atau edit GIF'),
        a('image-crop', 'Crop', 'Potong'),
        a('image-rotate', 'Rotate, mirror or straighten', 'Putar, cermin, atau luruskan'),
        a('image-round', 'Cut into a circle or round the corners', 'Potong bulat atau bulatkan sudutnya'),
        a('photo-to-sketch', 'Turn into a sketch or cartoon', 'Jadikan sketsa atau kartun'),
        a('gif-maker', 'Make a GIF from pictures', 'Gabung gambar jadi GIF'),
        a('social-image-resize', 'Fit for social media', 'Sesuaikan untuk media sosial'),
        a('favicon-generator', 'Make a website icon (favicon)', 'Buat ikon situs (favicon)'),
      ]),
      g('edit', 'Edit & fix', 'Edit & perbaiki', [
        a('image-bg-remove', 'Remove the background', 'Hapus latar belakang'),
        a('image-object-remove', 'Erase an object', 'Hapus objek'),
        a('image-upscale', 'Make it sharper / bigger', 'Pertajam / perbesar'),
        a('scan-deskew', 'Straighten a scanned page', 'Luruskan hasil pindaian'),
        a('image-annotate', 'Draw, add arrows or text', 'Coret, tambah panah atau teks'),
        a('image-portrait-blur', 'Blur the background (portrait)', 'Buramkan latar (potret)'),
        a('monochrome', 'Black & white', 'Hitam putih'),
        a('image-merge', 'Join images side by side', 'Gabung gambar berdampingan'),
      ]),
      g('private', 'Make it private', 'Jaga privasi', [
        a('image-face-blur', 'Blur faces', 'Buramkan wajah'),
        a('image-scrub', 'Remove location & camera info', 'Hapus info lokasi & kamera'),
        a('image-watermark', 'Add a watermark', 'Tambah watermark'),
        a('image-stamp', 'Stamp CONFIDENTIAL, PAID…', 'Cap RAHASIA, LUNAS…'),
      ]),
      g('convert', 'Convert', 'Konversi', [
        a('image-convert', 'Change format (JPG, PNG, WebP…)', 'Ubah format (JPG, PNG, WebP…)'),
        a('image-to-svg', 'Logo or drawing to SVG (vector)', 'Logo atau gambar garis ke SVG (vektor)'),
        a('svg-to-png', 'SVG to PNG or JPG', 'SVG ke PNG atau JPG'),
        a('image-heic-to-jpg', 'iPhone HEIC to JPG', 'HEIC iPhone ke JPG'),
        a('raw-to-image', 'Camera RAW to JPG', 'RAW kamera ke JPG'),
        a('images-to-pdf', 'Make a PDF', 'Jadikan PDF'),
        a('image-to-base64', 'Base64 / data URL', 'Base64 / data URL'),
      ]),
      g('read', 'Read text & codes', 'Baca teks & kode', [
        a('image-ocr', 'Copy the text in it', 'Salin teks di dalamnya'),
        a('image-receipt-scanner', 'Read a receipt', 'Baca struk'),
        a('qr-read', 'Read a QR code', 'Baca kode QR'),
        a('barcode-scanner', 'Scan a barcode', 'Pindai barcode'),
        a('image-palette', 'Pick its colours', 'Ambil palet warnanya'),
        a('color-blindness-sim', 'See it as colour-blind people do', 'Lihat seperti penderita buta warna'),
      ]),
      g('create', 'View & create', 'Lihat & buat', [
        a('image-viewer', 'View', 'Lihat'),
        a('svg-viewer', 'View an SVG', 'Lihat SVG'),
        a('meme-generator', 'Make a meme', 'Buat meme'),
        a('twibbon-maker', 'Put it in a twibbon frame', 'Pasang bingkai twibbon'),
        a('photo-collage', 'Make a collage', 'Buat kolase'),
        a('photo-slideshow', 'Make a video slideshow', 'Jadikan video slideshow'),
        a('image-qr', 'Put a QR code on it', 'Tempel kode QR'),
        a('pas-foto', 'Make a pas foto (ID photo)', 'Buat pas foto'),
      ]),
    ],
  },
  {
    slug: 'video', kind: 'object', icon: Film, color: 'bg-pink-500', category: 'Media',
    name: { en: 'Video', id: 'Video' },
    hint: { en: 'Compress, trim, to GIF…', id: 'Kompres, potong, ke GIF…' },
    question: { en: 'What do you want to do with your video?', id: 'Mau diapakan video Anda?' },
    seoTitle: { en: 'What to do with a video: compress, trim, convert, GIF', id: 'Apa yang bisa dilakukan dengan video: kompres, potong, konversi, GIF' },
    seoDescription: {
      en: 'Pick what you need to do with your video — make it smaller, trim, crop, rotate, turn it into a GIF or pull out the audio. Runs on your device, no upload.',
      id: 'Pilih yang ingin Anda lakukan dengan video — perkecil, potong, crop, putar, jadikan GIF, atau ambil audionya. Berjalan di perangkat Anda, tanpa unggahan.',
    },
    groups: [
      g('smaller', 'Make it smaller / convert', 'Perkecil / konversi', [
        a('video-compress', 'Compress', 'Kompres'),
        a('video-convert', 'Change format (MP4, WebM…)', 'Ubah format (MP4, WebM…)'),
        a('video-to-gif', 'Make a GIF', 'Jadikan GIF'),
        a('hls-to-mp4', 'Save a stream (.m3u8) as MP4', 'Simpan stream (.m3u8) sebagai MP4', false),
      ]),
      g('edit', 'Cut & edit', 'Potong & edit', [
        a('media-trim', 'Trim', 'Potong durasi'),
        a('video-crop', 'Crop', 'Crop'),
        a('video-speed', 'Speed up / slow down', 'Percepat / perlambat'),
        a('video-reverse', 'Reverse / boomerang', 'Balik / boomerang'),
        a('video-rotate', 'Rotate', 'Putar'),
        a('video-merge', 'Join videos', 'Gabung video'),
        a('photo-slideshow', 'Make a video from photos', 'Buat video dari foto', false),
        a('video-audio-replace', 'Remove or replace the sound', 'Hapus atau ganti suara'),
        a('audio-volume', 'Make the sound louder', 'Keraskan suaranya', false),
        a('video-subtitle', 'Add subtitles', 'Tambah subtitle'),
        a('video-text', 'Add text or a logo', 'Tambah teks atau logo'),
      ]),
      g('extract', 'Get audio or frames', 'Ambil audio atau frame', [
        a('video-to-audio', 'Extract the audio', 'Ambil audionya'),
        a('video-frames', 'Save frames as images', 'Simpan frame sebagai gambar'),
      ]),
      g('watch', 'Watch & subtitles', 'Tonton & subtitle', [
        a('video-player', 'Play it', 'Putar'),
        a('subtitle-editor', 'Edit subtitles', 'Edit subtitle'),
        a('media-info', 'See codec & resolution', 'Lihat codec & resolusi'),
      ]),
    ],
  },
  {
    slug: 'audio', kind: 'object', icon: Music, color: 'bg-purple-500',
    name: { en: 'Audio', id: 'Audio' },
    hint: { en: 'Convert, transcribe…', id: 'Konversi, transkripsi…' },
    question: { en: 'What do you want to do with your audio?', id: 'Mau diapakan audio Anda?' },
    seoTitle: { en: 'What to do with audio: convert, trim, transcribe', id: 'Apa yang bisa dilakukan dengan audio: konversi, potong, transkripsi' },
    seoDescription: {
      en: 'Pick what you need to do with audio — convert to MP3, trim, turn speech into text, read text aloud or record your voice. Private, in your browser.',
      id: 'Pilih yang ingin Anda lakukan dengan audio — konversi ke MP3, potong, ubah suara jadi teks, bacakan teks, atau rekam suara. Privat, di browser Anda.',
    },
    groups: [
      g('convert', 'Convert & trim', 'Konversi & potong', [
        a('audio-convert', 'Change format (MP3, WAV…)', 'Ubah format (MP3, WAV…)'),
        a('media-trim', 'Trim', 'Potong durasi'),
        a('audio-merge', 'Join several files into one', 'Gabung beberapa berkas jadi satu'),
        a('audio-volume', 'Make it louder / normalize', 'Perbesar volume / normalisasi'),
        a('audio-speed-pitch', 'Change speed or pitch', 'Ubah kecepatan atau nada'),
        a('media-info', 'See its details', 'Lihat detailnya'),
      ]),
      g('speech', 'Record & transcribe', 'Rekam & transkripsi', [
        a('voice-to-text', 'Turn speech into text', 'Ubah suara jadi teks'),
        a('voice-recorder', 'Record your voice', 'Rekam suara', false),
        a('text-to-speech', 'Read text aloud', 'Bacakan teks', false),
        a('live-captions', 'Live captions', 'Teks langsung', false),
      ]),
      g('listen', 'Listen & tune', 'Dengar & setel', [
        a('music-player', 'Play music', 'Putar musik'),
        a('bpm-finder', 'Find the BPM of a song', 'Cari BPM lagu'),
        a('tuner', 'Tune an instrument', 'Setel instrumen', false),
        a('online-piano', 'Play the piano', 'Main piano', false),
      ]),
    ],
  },
  {
    slug: 'word', kind: 'object', icon: FileType, color: 'bg-teal-500', category: 'Documents',
    name: { en: 'Word / document', id: 'Word / dokumen' },
    hint: { en: 'Open, convert to PDF…', id: 'Buka, ubah ke PDF…' },
    question: { en: 'What do you want to do with your document?', id: 'Mau diapakan dokumen Anda?' },
    seoTitle: { en: 'What to do with a Word file: open, convert to PDF and more', id: 'Apa yang bisa dilakukan dengan berkas Word: buka, ubah ke PDF' },
    seoDescription: {
      en: 'Open Word, OpenDocument, PowerPoint, Pages and e-book files without an office app, or convert them to PDF — all in your browser, nothing uploaded.',
      id: 'Buka berkas Word, OpenDocument, PowerPoint, Pages, dan e-book tanpa aplikasi kantor, atau ubah ke PDF — semua di browser Anda, tanpa unggahan.',
    },
    groups: [
      g('open', 'Open & read', 'Buka & baca', [
        a('docx-viewer', 'Open a Word file', 'Buka berkas Word'),
        a('doc-viewer', 'Open an old .doc file', 'Buka berkas .doc lama'),
        a('odt-viewer', 'Open an OpenDocument file', 'Buka berkas OpenDocument'),
        a('pptx-viewer', 'Open a PowerPoint', 'Buka PowerPoint'),
        a('iwork-viewer', 'Open Pages, Numbers or Keynote', 'Buka Pages, Numbers, atau Keynote'),
        a('epub-reader', 'Read an e-book', 'Baca e-book'),
        a('markdown', 'Open & edit Markdown', 'Buka & edit Markdown'),
      ]),
      g('convert', 'Convert', 'Konversi', [
        a('docx-to-pdf', 'Word to PDF', 'Word ke PDF'),
        a('pptx-to-pdf', 'PowerPoint to PDF', 'PowerPoint ke PDF'),
        a('document-convert', 'Change format (DOCX, ODT, RTF…)', 'Ubah format (DOCX, ODT, RTF…)'),
        a('pdf-to-docx', 'PDF to Word', 'PDF ke Word', false),
        a('epub-to-pdf', 'E-book (EPUB) to PDF', 'E-book (EPUB) ke PDF', false),
      ]),
      g('create', 'Create', 'Buat', [
        a('invoice-generator', 'Make an invoice', 'Buat invoice', false),
        a('cv-maker', 'Make a CV', 'Buat CV', false),
        a('surat-lamaran', 'Write a job application letter', 'Buat surat lamaran kerja', false),
        a('citation-generator', "Make a reference list (APA, MLA, Harvard)", "Buat daftar pustaka (APA, MLA, Harvard)", false),
        a('kuitansi-generator', 'Make a receipt (kuitansi)', 'Buat kuitansi', false),
        a('label-maker', 'Make shipping, price or name labels', 'Buat label pengiriman, harga, atau nama', false),
        a('surat-generator', 'Write a formal letter (izin, kuasa, resign…)', 'Buat surat (izin, kuasa, resign…)', false),
        a('certificate-maker', "Make certificates for a list of names", "Buat sertifikat untuk banyak nama", false),
        a('attendance-sheet', "Make an attendance or sign-in sheet", "Buat daftar hadir atau absensi", false),
        a('invitation-maker', "Make an invitation (birthday, wedding, aqiqah…)", "Buat undangan (ulang tahun, tahlilan, aqiqah…)", false),
      ]),
    ],
  },
  {
    slug: 'spreadsheet', kind: 'object', icon: Sheet, color: 'bg-lime-600',
    name: { en: 'Spreadsheet', id: 'Spreadsheet' },
    hint: { en: 'Open, to PDF, CSV…', id: 'Buka, ke PDF, CSV…' },
    question: { en: 'What do you want to do with your spreadsheet?', id: 'Mau diapakan spreadsheet Anda?' },
    seoTitle: { en: 'What to do with a spreadsheet: open Excel, CSV, convert', id: 'Apa yang bisa dilakukan dengan spreadsheet: buka Excel, CSV, konversi' },
    seoDescription: {
      en: 'Open Excel and CSV files without Excel, turn them into PDF or JSON, or get a table out of a PDF — privately in your browser.',
      id: 'Buka berkas Excel dan CSV tanpa Excel, ubah ke PDF atau JSON, atau ambil tabel dari PDF — secara privat di browser Anda.',
    },
    groups: [
      g('open', 'Open', 'Buka', [
        a('spreadsheet-viewer', 'Open Excel or CSV', 'Buka Excel atau CSV'),
      ]),
      g('convert', 'Convert', 'Konversi', [
        a('excel-to-pdf', 'Excel to PDF', 'Excel ke PDF'),
        a('csv-json', 'CSV to JSON', 'CSV ke JSON'),
        a('vcard-csv', 'Contacts (vCard) ↔ CSV', 'Kontak (vCard) ↔ CSV'),
        a('pdf-to-excel', 'Table from a PDF', 'Tabel dari PDF', false),
      ]),
    ],
  },
  {
    slug: 'ktp', kind: 'object', icon: IdCard, color: 'bg-orange-500',
    name: { en: 'KTP / ID', id: 'KTP / ID' },
    hint: { en: 'NIK, pas foto…', id: 'NIK, pas foto…' },
    question: { en: 'What do you want to do with your KTP or ID?', id: 'Mau diapakan KTP atau identitas Anda?' },
    seoTitle: { en: 'KTP & ID tools: check a NIK, pas foto, safe copies', id: 'Tool KTP & identitas: cek NIK, pas foto, salinan aman' },
    seoDescription: {
      en: 'Check what a NIK or NPWP says, make a pas foto, and share a safe watermarked copy of your KTP — on your device, nothing uploaded.',
      id: 'Cek isi NIK atau NPWP, buat pas foto, dan bagikan salinan KTP yang aman dengan watermark — di perangkat Anda, tanpa unggahan.',
    },
    groups: [
      g('check', 'Check numbers', 'Cek nomor', [
        a('nik-decoder', 'Check a NIK (KTP number)', 'Cek NIK (nomor KTP)', false),
        a('npwp-validator', 'Check an NPWP', 'Cek NPWP', false),
      ]),
      g('photo', 'Pas foto', 'Pas foto', [
        a('pas-foto', 'Make a pas foto (2x3, 3x4, 4x6)', 'Buat pas foto (2x3, 3x4, 4x6)'),
      ]),
      g('safe', 'Share a safe copy', 'Bagikan salinan aman', [
        a('image-watermark', 'Add "for verification only"', 'Tambah "hanya untuk verifikasi"'),
        a('image-face-blur', 'Blur the photo', 'Buramkan fotonya'),
        a('pdf-redact', 'Black out numbers in a PDF', 'Sensor nomor di PDF', false),
      ]),
      g('scan', 'Scan & read', 'Pindai & baca', [
        a('scan-deskew', 'Straighten a photo of your KTP', 'Luruskan foto KTP'),
        a('image-ocr', 'Copy the text', 'Salin teksnya'),
        a('images-to-pdf', 'Make a PDF', 'Jadikan PDF'),
      ]),
    ],
  },
  {
    slug: 'text', kind: 'object', icon: Type, color: 'bg-slate-500',
    name: { en: 'Text', id: 'Teks' },
    hint: { en: 'Count, compare, translate…', id: 'Hitung, bandingkan, terjemah…' },
    question: { en: 'What do you want to do with your text?', id: 'Mau diapakan teks Anda?' },
    seoTitle: { en: 'What to do with text: count words, compare, translate', id: 'Apa yang bisa dilakukan dengan teks: hitung kata, bandingkan, terjemah' },
    seoDescription: {
      en: 'Count words, clean up, compare or sort text, change its case, translate between English and Indonesian, or spell a number in words — privately.',
      id: 'Hitung kata, rapikan, bandingkan atau urutkan teks, ubah huruf, terjemahkan Inggris–Indonesia, atau tulis angka dengan huruf — secara privat.',
    },
    groups: [
      g('count', 'Count & clean', 'Hitung & rapikan', [
        a('word-counter', 'Count words & characters', 'Hitung kata & karakter'),
        a('text-cleanup', 'Clean up spaces & line breaks', 'Rapikan spasi & baris'),
        a('url-cleaner', 'Remove tracking from links', 'Hapus pelacak dari tautan'),
      ]),
      g('compare', 'Compare & sort', 'Bandingkan & urutkan', [
        a('text-diff', 'Compare two texts', 'Bandingkan dua teks'),
        a('compare-lists', 'Compare two lists', 'Bandingkan dua daftar'),
        a('sort-lines', 'Sort lines', 'Urutkan baris'),
      ]),
      g('style', 'Change & translate', 'Ubah & terjemahkan', [
        a('translator', 'Translate English ↔ Indonesian', 'Terjemahkan Inggris ↔ Indonesia'),
        a('case-converter', 'UPPER / lower / Title case', 'HURUF BESAR / kecil / Judul'),
        a('fancy-text', 'Fancy fonts', 'Huruf unik'),
        a('slugify', 'Make a URL slug', 'Buat slug URL'),
        a('terbilang', 'Spell a number in words', 'Tulis angka dengan huruf (terbilang)'),
        a('braille-converter', 'Braille', 'Braille'),
        a('html-markdown', 'HTML ↔ Markdown', 'HTML ↔ Markdown'),
        a('lorem-ipsum', 'Placeholder text', 'Teks contoh (lorem ipsum)', false),
        a('emoji-picker', 'Find an emoji', 'Cari emoji', false),
        a('morse-code', "Morse code", "Kode Morse"),
        a('text-to-binary', "Binary code & ciphers", "Kode biner & sandi"),
        a('text-repeater', "Repeat text, blank characters", "Ulangi teks, karakter kosong"),
      ]),
    ],
  },
  {
    slug: 'code', kind: 'object', icon: Braces, color: 'bg-blue-500', category: 'Dev',
    name: { en: 'Code & data', id: 'Kode & data' },
    hint: { en: 'JSON, Base64, hash…', id: 'JSON, Base64, hash…' },
    question: { en: 'What do you want to do with your code or data?', id: 'Mau diapakan kode atau data Anda?' },
    seoTitle: { en: 'Developer tasks: format JSON, encode, hash, convert data', id: 'Tugas developer: format JSON, encode, hash, konversi data' },
    seoDescription: {
      en: 'Format and view JSON, YAML and SQL, convert between data formats, encode, decode and hash, and generate UUIDs, passwords and QR codes — in your browser.',
      id: 'Format dan lihat JSON, YAML, dan SQL, konversi antar format data, encode, decode, dan hash, serta buat UUID, password, dan kode QR — di browser Anda.',
    },
    groups: [
      g('format', 'Format & view', 'Format & lihat', [
        a('json-format', 'Format JSON', 'Format JSON'),
        a('json-viewer', 'Explore JSON as a tree', 'Jelajahi JSON sebagai pohon'),
        a('yaml-viewer', 'View YAML', 'Lihat YAML'),
        a('toml-viewer', 'View TOML', 'Lihat TOML'),
        a('json-compare', 'Compare JSON', 'Bandingkan JSON'),
        a('sql-format', 'Format SQL', 'Format SQL'),
        a('code-beautify', 'Beautify code', 'Rapikan kode'),
        a('minifier', 'Minify code', 'Perkecil kode (minify)'),
        a('regex-tester', 'Test a regex', 'Uji regex'),
        a('cron-expression', 'Read a cron schedule', 'Baca jadwal cron'),
        a('html-viewer', "HTML, CSS & JS live preview", "Pratinjau langsung HTML, CSS & JS"),
      ]),
      g('convert', 'Convert', 'Konversi', [
        a('json-yaml', 'JSON ↔ YAML', 'JSON ↔ YAML'),
        a('json-xml', 'JSON ↔ XML', 'JSON ↔ XML'),
        a('json-toml', 'JSON ↔ TOML', 'JSON ↔ TOML'),
        a('csv-json', 'CSV ↔ JSON', 'CSV ↔ JSON'),
        a('timestamp', 'Unix timestamp ↔ date', 'Timestamp Unix ↔ tanggal'),
        a('base-convert', 'Number bases (hex, binary…)', 'Basis bilangan (hex, biner…)'),
        a('color-convert', 'Colour formats', 'Format warna'),
        a('json-to-code', "JSON → TypeScript, Go, Python types", "JSON → tipe TypeScript, Go, Python"),
      ]),
      g('encode', 'Encode, hash & keys', 'Encode, hash & kunci', [
        a('base64', 'Base64', 'Base64'),
        a('url-encode', 'URL encode', 'URL encode'),
        a('jwt-decode', 'Decode a JWT', 'Decode JWT'),
        a('hash-text', 'Hash text', 'Hash teks'),
        a('text-encrypt', 'Encrypt text', 'Enkripsi teks'),
        a('qris-decoder', 'Decode a QRIS code', 'Decode kode QRIS', false),
        a('gpg-tool', 'GPG', 'GPG'),
        a('openssl-tool', 'OpenSSL', 'OpenSSL'),
        a('ssh-keygen', 'Make an SSH key', 'Buat kunci SSH', false),
        a('text-to-binary', "Text ↔ binary & hex, ciphers", "Teks ↔ biner & hex, sandi"),
        a('password-strength', "Check a password's strength", "Cek kekuatan password", false),
      ]),
      g('generate', 'Generate', 'Buat', [
        a('uuid-gen', 'UUID', 'UUID', false),
        a('password-gen', 'Password', 'Password', false),
        a('qr-gen', 'QR code', 'Kode QR', false),
        a('whatsapp-link', "WhatsApp chat link", "Link chat WhatsApp", false),
        a('barcode-generator', 'Barcode', 'Barcode', false),
        a('css-generator', 'CSS (shadows, gradients…)', 'CSS (bayangan, gradien…)', false),
        a('contrast-checker', 'Check colour contrast', 'Cek kontras warna', false),
        a('username-generator', "Username or random name", "Username atau nama acak", false),
        a('meta-tag-generator', "Meta tags, robots.txt & sitemap", "Meta tag, robots.txt & sitemap", false),
        a('utm-builder', "UTM campaign links", "Link kampanye UTM", false),
        a('fake-data-generator', "Fake test data (CSV, JSON, SQL)", "Data dummy (CSV, JSON, SQL)", false),
      ]),
      g('system', 'Network & system', 'Jaringan & sistem', [
        a('api-client', 'Send API requests', 'Kirim request API'),
        a('http-status', 'HTTP status codes', 'Kode status HTTP', false),
        a('mime-lookup', 'MIME types', 'Tipe MIME', false),
        a('cidr-calculator', 'CIDR / subnet', 'CIDR / subnet', false),
        a('linux-terminal', 'Linux terminal', 'Terminal Linux', false),
        a('dockerfile-build', 'Build a Dockerfile', 'Build Dockerfile'),
        a('my-ip', 'What is my IP', 'Cek IP saya', false),
        a('dns-lookup', 'DNS lookup & propagation', 'Cek DNS & propagasi', false),
        a('ssl-checker', 'Check an SSL certificate', 'Cek sertifikat SSL', false),
        a('browser-info', 'My browser info', 'Info browser saya', false),
        a('clipboard-inspector', 'Inspect the clipboard', 'Periksa clipboard', false),
        a('chmod-calculator', "Linux file permissions (chmod)", "Izin berkas Linux (chmod)", false),
      ]),
    ],
  },
  {
    slug: 'files', kind: 'object', icon: FolderArchive, color: 'bg-yellow-500', category: 'Files',
    name: { en: 'Files / zip', id: 'Berkas / zip' },
    hint: { en: 'Zip, unzip, encrypt…', id: 'Zip, ekstrak, enkripsi…' },
    question: { en: 'What do you want to do with your files?', id: 'Mau diapakan berkas Anda?' },
    seoTitle: { en: 'What to do with files: zip, unzip, encrypt, split', id: 'Apa yang bisa dilakukan dengan berkas: zip, ekstrak, enkripsi, pisah' },
    seoDescription: {
      en: 'Zip and unzip, encrypt, split or hash files, convert fonts and open unusual files like 3D models, DICOM scans and emails — all on your device.',
      id: 'Zip dan ekstrak, enkripsi, pisah atau hash berkas, konversi font, dan buka berkas khusus seperti model 3D, DICOM, dan email — semua di perangkat Anda.',
    },
    groups: [
      g('zip', 'Zip & unzip', 'Zip & ekstrak', [
        a('zip', 'Make a zip', 'Buat zip'),
        a('archive-extract', 'Open a zip, 7z or rar', 'Buka zip, 7z, atau rar'),
      ]),
      g('lock', 'Lock & split', 'Kunci & pisah', [
        a('file-crypt', 'Encrypt with a password', 'Enkripsi dengan kata sandi'),
        a('file-split', 'Split into parts', 'Pisah jadi beberapa bagian'),
        a('hash', 'Get its SHA-256 hash', 'Dapatkan hash SHA-256'),
      ]),
      g('other', 'Open other files', 'Buka berkas lain', [
        a('font-convert', 'Convert a font', 'Konversi font'),
        a('3d-viewer', 'View a 3D model', 'Lihat model 3D'),
        a('dicom-viewer', 'View a DICOM scan', 'Lihat hasil pindai DICOM'),
        a('eml-viewer', 'Open an email (.eml)', 'Buka email (.eml)'),
        a('gedcom-viewer', 'Open a family tree (GEDCOM)', 'Buka silsilah (GEDCOM)'),
      ]),
    ],
  },
];

export const tasks: ObjectDef[] = [
  {
    slug: 'calculate', kind: 'task', icon: Calculator, color: 'bg-lime-500', category: 'Calculators',
    name: { en: 'Calculate', id: 'Hitung' },
    hint: { en: 'BMI, KPR, zakat…', id: 'BMI, KPR, zakat…' },
    question: { en: 'What do you want to calculate?', id: 'Mau menghitung apa?' },
    seoTitle: { en: 'Calculators: percentage, BMI, KPR, zakat, THR and more', id: 'Kalkulator: persen, BMI, KPR, zakat, THR, dan lainnya' },
    seoDescription: {
      en: 'Everyday calculators — percentages, units, age, BMI, mortgages (KPR), zakat, THR, tax and dates. Free and private.',
      id: 'Kalkulator sehari-hari — persen, satuan, umur, BMI, KPR, zakat, THR, pajak, dan tanggal. Gratis dan privat.',
    },
    groups: [
      g('everyday', 'Everyday', 'Sehari-hari', [
        a('percentage-calculator', 'Percentage', 'Persen', false),
        a('discount-calculator', "Discount / sale price", "Diskon / harga promo", false),
        a('scientific-calculator', 'Scientific calculator', 'Kalkulator ilmiah', false),
        a('unit-converter', 'Convert units', 'Konversi satuan', false),
        a('roman-numerals', 'Roman numerals', 'Angka Romawi', false),
        a('wheel-spinner', 'Pick at random (wheel)', 'Pilih acak (roda)', false),
        a('random-generator', "Random number, dice & coin", "Angka acak, dadu & koin", false),
        a('aspect-ratio-calculator', "Aspect ratio & screen PPI", "Rasio aspek & PPI layar", false),
        a('split-bill', "Split a bill with friends", "Split bill / patungan", false),
      ]),
      g('maths', 'Maths', 'Matematika', [
        a('fraction-calculator', "Fractions with steps", "Pecahan & caranya", false),
        a('gcd-lcm-calculator', "GCD, LCM & prime factors", "FPB, KPK & faktor prima", false),
        a('equation-solver', "Solve an equation", "Selesaikan persamaan", false),
        a('graphing-calculator', "Draw the graph of a function", "Gambar grafik fungsi", false),
        a('area-volume-calculator', "Area, volume, tiles & paint", "Luas, volume, keramik & cat", false),
        a('matrix-calculator', "Matrices", "Matriks", false),
        a('statistics-calculator', "Average, median & standard deviation", "Rata-rata, median & simpangan baku", false),
      ]),
      g('people', 'Health & study', 'Kesehatan & studi', [
        a('age-calculator', 'Age', 'Umur', false),
        a('due-date-calculator', "Pregnancy due date", "HPL & usia kehamilan", false),
        a('ovulation-calculator', "Fertile days & next period", "Masa subur & jadwal haid", false),
        a('bmi-calculator', 'BMI', 'BMI', false),
        a('body-fat-calculator', "Body fat & ideal weight", "Lemak tubuh & berat badan ideal", false),
        a('tdee-calculator', 'Daily calories (TDEE)', 'Kalori harian (TDEE)', false),
        a('calories-burned-calculator', "Calories burned by exercise", "Kalori terbakar saat olahraga", false),
        a('water-intake-calculator', "Water to drink a day", "Kebutuhan air minum", false),
        a('sleep-calculator', "Bedtime & sleep cycles", "Jam tidur & siklus tidur", false),
        a('pace-calculator', "Running pace & splits", "Pace & split lari", false),
        a('gpa-calculator', 'GPA / IPK', 'IPK', false),
      ]),
      g('study', 'School & exams', 'Sekolah & ujian', [
        a('cpns-skd-simulator', "CPNS SKD practice test", "Simulasi SKD CPNS", false),
        a('snbp-rapor-calculator', "Report card average & SNBP quota", "Rata-rata rapor & kuota SNBP", false),
        a('grade-calculator', "Final grade & what you need on the exam", "Nilai akhir & nilai UAS yang diperlukan", false),
      ]),
      g('money', 'Money (Indonesia)', 'Uang (Indonesia)', [
        a('kpr-calculator', 'Mortgage (KPR)', 'KPR', false),
        a('loan-calculator', "Loan instalment (flat / annuity)", "Cicilan pinjaman (flat / anuitas)", false),
        a('compound-interest-calculator', "Compound interest & investment", "Bunga majemuk & investasi", false),
        a('zakat-calculator', 'Zakat', 'Zakat', false),
        a('waris-calculator', "Islamic inheritance (faraid)", "Pembagian waris Islam (faraid)", false),
        a('gold-calculator', "Gold value & buyback", "Nilai emas & buyback", false),
        a('thr-calculator', 'THR', 'THR', false),
        a('salary-calculator', "Net salary (PPh 21 & BPJS)", "Gaji bersih (PPh 21 & BPJS)", false),
        a('currency-converter', "Currency converter (rupiah)", "Konversi mata uang (kurs rupiah)", false),
        a('ppn-pph-calculator', 'PPN & PPh tax', 'Pajak PPN & PPh', false),
      ]),
      g('work', "Work & tax (Indonesia)", "Kerja & pajak", [
        a('pesangon-calculator', "Severance pay (pesangon)", "Pesangon PHK", false),
        a('lembur-calculator', "Overtime pay", "Upah lembur", false),
        a('spt-tahunan-calculator', "Annual tax return (SPT) & 0.5% UMKM", "SPT Tahunan & pajak UMKM 0,5%", false),
      ]),
      g('home', "Home & vehicle costs", "Biaya rumah & kendaraan", [
        a('pajak-kendaraan-calculator', "Vehicle tax & late fine", "Pajak kendaraan & denda", false),
        a('token-listrik-calculator', "Electricity token & bill (PLN)", "Token & tagihan listrik", false),
        a('bbm-calculator', "Fuel cost of a trip", "Biaya bensin perjalanan", false),
      ]),
      g('selling', 'Selling & small business', 'Jualan & usaha', [
        a('marketplace-profit', 'Marketplace fees & profit', 'Biaya & laba marketplace', false),
        a('hpp-calculator', 'Production cost (HPP) & selling price', 'HPP & harga jual', false),
        a('label-maker', 'Shipping & price labels', 'Label pengiriman & harga', false),
      ]),
      g('dates', 'Dates', 'Tanggal', [
        a('date-duration', 'Days between dates', 'Selisih hari', false),
        a('time-calculator', "Hours & work time", "Selisih jam & jam kerja", false),
        a('timezone-converter', 'Time zones', 'Zona waktu', false),
        a('kalender-indonesia', 'Indonesian calendar & holidays', 'Kalender & libur nasional', false),
        a('hijri-converter', "Hijri ⇄ Gregorian dates", "Tanggal Hijriah ⇄ Masehi", false),
        a('jadwal-sholat', 'Prayer times', 'Jadwal sholat', false),
        a('imsakiyah-ramadan', "Ramadan imsak & iftar times", "Jadwal imsakiyah & buka puasa", false),
        a('weton-calculator', "Javanese weton & selamatan days", "Weton, neptu & selamatan", false),
      ]),
    ],
  },
  {
    slug: 'test-device', kind: 'task', icon: MonitorCheck, color: 'bg-rose-500', category: 'Testers',
    name: { en: 'Test my device', id: 'Tes perangkat' },
    hint: { en: 'Mic, camera, keyboard…', id: 'Mik, kamera, keyboard…' },
    question: { en: 'What do you want to test?', id: 'Mau mengetes apa?' },
    seoTitle: { en: 'Test your device: mic, webcam, speakers, keyboard, screen', id: 'Tes perangkat: mikrofon, webcam, speaker, keyboard, layar' },
    seoDescription: {
      en: 'Check your microphone, webcam, speakers, keyboard, mouse, screen and internet speed, or flash a board — right in your browser.',
      id: 'Cek mikrofon, webcam, speaker, keyboard, mouse, layar, dan kecepatan internet, atau flash board — langsung di browser Anda.',
    },
    groups: [
      g('test', 'Test', 'Tes', [
        a('device-test', 'Everything at once', 'Semua sekaligus', false),
        a('mic-test', 'Microphone', 'Mikrofon', false),
        a('webcam-test', 'Webcam', 'Webcam', false),
        a('speaker-test', 'Speakers', 'Speaker', false),
        a('keyboard-test', 'Keyboard', 'Keyboard', false),
        a('mouse-test', 'Mouse', 'Mouse', false),
        a('screen-test', 'Screen (dead pixels)', 'Layar (dead pixel)', false),
        a('speed-test', 'Internet speed', 'Kecepatan internet', false),
        a('typing-test', 'Typing speed', 'Kecepatan mengetik', false),
        a('cps-test', "Click speed (CPS)", "Kecepatan klik (CPS)", false),
        a('reaction-test', "Your reaction time", "Kecepatan reaksi Anda", false),
        a('online-ruler', "Ruler & protractor on screen", "Penggaris & busur di layar", false),
        a('decibel-meter', "Noise level (decibel meter)", "Tingkat kebisingan (desibel)", false),
        a('compass-level', "Compass & spirit level", "Kompas & waterpas", false),
      ]),
      g('flash', 'Flash a board or phone', 'Flash board atau ponsel', [
        a('esp-flasher', 'ESP32 / ESP8266', 'ESP32 / ESP8266', false),
        a('arduino-uploader', 'Arduino', 'Arduino', false),
        a('adb-fastboot', 'Android (ADB / fastboot)', 'Android (ADB / fastboot)', false),
      ]),
    ],
  },
  {
    slug: 'record', kind: 'task', icon: CircleDot, color: 'bg-red-600',
    name: { en: 'Record', id: 'Rekam' },
    hint: { en: 'Screen, camera, voice…', id: 'Layar, kamera, suara…' },
    question: { en: 'What do you want to record?', id: 'Mau merekam apa?' },
    seoTitle: { en: 'Record your screen, camera or voice in the browser', id: 'Rekam layar, kamera, atau suara di browser' },
    seoDescription: {
      en: 'Record your screen, webcam or voice, take a screenshot or a photo, or read from a teleprompter — no install, nothing uploaded.',
      id: 'Rekam layar, webcam, atau suara, ambil tangkapan layar atau foto, atau baca teleprompter — tanpa instal, tanpa unggahan.',
    },
    groups: [
      g('record', 'Record', 'Rekam', [
        a('screen-recorder', 'My screen', 'Layar saya', false),
        a('video-recorder', 'My camera', 'Kamera saya', false),
        a('voice-recorder', 'My voice', 'Suara saya', false),
        a('screenshot', 'Take a screenshot', 'Ambil tangkapan layar', false),
        a('camera-capture', 'Take a photo', 'Ambil foto', false),
        a('teleprompter', 'Teleprompter', 'Teleprompter', false),
      ]),
    ],
  },
  {
    slug: 'send', kind: 'task', icon: Send, color: 'bg-cyan-500', category: 'Network',
    name: { en: 'Send between devices', id: 'Kirim antar perangkat' },
    hint: { en: 'Files, calls, screen…', id: 'Berkas, panggilan, layar…' },
    question: { en: 'What do you want to send?', id: 'Mau mengirim apa?' },
    seoTitle: { en: 'Send files, call or share your screen device to device', id: 'Kirim berkas, telepon, atau bagikan layar antar perangkat' },
    seoDescription: {
      en: 'Send files straight from one device to another, make a video call or share your screen — peer to peer, no account.',
      id: 'Kirim berkas langsung dari satu perangkat ke perangkat lain, video call, atau bagikan layar — peer-to-peer, tanpa akun.',
    },
    groups: [
      g('send', 'Send & connect', 'Kirim & terhubung', [
        a('file-transfer', 'Send files', 'Kirim berkas', false),
        a('video-call', 'Video call', 'Video call', false),
        a('screen-share', 'Share my screen', 'Bagikan layar', false),
        a('optical-transfer', 'Send with QR codes (no network)', 'Kirim lewat kode QR (tanpa jaringan)', false),
        a('whatsapp-link', "WhatsApp chat link", "Link chat WhatsApp", false),
      ]),
    ],
  },
  {
    slug: 'notes', kind: 'task', icon: PenLine, color: 'bg-purple-500', category: 'Draw',
    name: { en: 'Notes & sketches', id: 'Catatan & sketsa' },
    hint: { en: 'Whiteboard, notepad…', id: 'Papan tulis, catatan…' },
    question: { en: 'What do you want to write or draw?', id: 'Mau menulis atau menggambar apa?' },
    seoTitle: { en: 'Notes & sketches: whiteboard, notepad, to-do, signature', id: 'Catatan & sketsa: papan tulis, notepad, to-do, tanda tangan' },
    seoDescription: {
      en: 'Sketch on a whiteboard, draw a database diagram, sign your name, keep notes and to-dos, or try code and SQL — saved on your device.',
      id: 'Coret di papan tulis, gambar diagram database, buat tanda tangan, simpan catatan dan to-do, atau coba kode dan SQL — tersimpan di perangkat Anda.',
    },
    groups: [
      g('draw', 'Draw', 'Gambar', [
        a('whiteboard', 'Whiteboard', 'Papan tulis', false),
        a('mind-map', "Mind map", "Mind map", false),
        a('db-diagram', 'Database diagram', 'Diagram database', false),
        a('signature', 'Draw a signature', 'Buat tanda tangan', false),
      ]),
      g('write', 'Write', 'Tulis', [
        a('notepad', 'Notepad', 'Notepad', false),
        a('todo', 'To-do list', 'Daftar tugas', false),
        a('kanban-board', "Kanban board", "Papan kanban", false),
        a('flashcards', "Study with flashcards", "Belajar dengan flashcard", false),
        a('code-scratchpad', 'Code scratchpad', 'Coret-coret kode', false),
        a('sqlite-playground', 'Try SQL (SQLite)', 'Coba SQL (SQLite)', false),
      ]),
    ],
  },
  {
    slug: 'maps', kind: 'task', icon: MapIcon, color: 'bg-emerald-500', category: 'Maps',
    name: { en: 'Maps & places', id: 'Peta & lokasi' },
    hint: { en: 'Coordinates, GPX…', id: 'Koordinat, GPX…' },
    question: { en: 'What do you want to do with a map?', id: 'Mau melakukan apa dengan peta?' },
    seoTitle: { en: 'Maps: convert coordinates, view GPX and KML, export a map', id: 'Peta: konversi koordinat, lihat GPX dan KML, ekspor peta' },
    seoDescription: {
      en: 'Convert coordinates, explore and export maps, and open GeoJSON, GPX and KML files — built on open map data, in your browser.',
      id: 'Konversi koordinat, jelajahi dan ekspor peta, serta buka berkas GeoJSON, GPX, dan KML — dengan data peta terbuka, di browser Anda.',
    },
    groups: [
      g('maps', 'Maps', 'Peta', [
        a('map-explorer', 'Explore a map', 'Jelajahi peta', false),
        a('coord-convert', 'Convert coordinates', 'Konversi koordinat', false),
        a('geo-viewer', 'Open GPX, KML or GeoJSON', 'Buka GPX, KML, atau GeoJSON', false),
        a('static-map', 'Export a map image', 'Ekspor gambar peta', false),
      ]),
    ],
  },
  {
    slug: 'play', kind: 'task', icon: Gamepad2, color: 'bg-fuchsia-500', category: 'Games',
    name: { en: 'Play a game', id: 'Main game' },
    hint: { en: '2048, snake…', id: '2048, snake…' },
    question: { en: 'What do you want to play?', id: 'Mau main apa?' },
    seoTitle: { en: 'Free browser games: 2048, snake, word guess and more', id: 'Game browser gratis: 2048, snake, tebak kata, dan lainnya' },
    seoDescription: {
      en: 'Quick free games that run in your browser and work offline — 2048, snake, word guess, block puzzle and more. No ads in the game, no sign-up.',
      id: 'Game gratis singkat yang berjalan di browser dan bisa offline — 2048, snake, tebak kata, block puzzle, dan lainnya. Tanpa daftar.',
    },
    groups: [
      g('games', 'Games', 'Game', [
        a('2048', '2048', '2048', false),
        a('snake', 'Snake', 'Snake', false),
        a('word-guess', 'Word guess', 'Tebak kata', false),
        a('block-puzzle', 'Block puzzle', 'Block puzzle', false),
        a('fruit-merge', 'Fruit merge', 'Gabung buah', false),
        a('onet', 'Onet', 'Onet', false),
        a('dino-run', 'Dino run', 'Dino run', false),
        a('flappy-bird', 'Flappy bird', 'Flappy bird', false),
      ]),
      g('classics', 'Board & card games', 'Game papan & kartu', [
        a('sudoku', "Sudoku", "Sudoku", false),
        a('tic-tac-toe', "Tic-tac-toe", "Tic-tac-toe (XOX)", false),
        a('chess', "Chess vs computer", "Catur lawan komputer", false),
        a('mine-finder', "Mine finder", "Cari ranjau", false),
        a('solitaire', "Solitaire", "Solitaire", false),
        a('memory-game', "Memory game (find pairs)", "Game memori (cari pasangan)", false),
      ]),
    ],
  },
  {
    slug: 'time', kind: 'task', icon: Timer, color: 'bg-indigo-500',
    name: { en: 'Time & focus', id: 'Waktu & fokus' },
    hint: { en: 'Timer, pomodoro, calm…', id: 'Timer, pomodoro, tenang…' },
    question: { en: 'What do you need?', id: 'Butuh apa?' },
    seoTitle: { en: 'Timers & focus: pomodoro, stopwatch, white noise', id: 'Timer & fokus: pomodoro, stopwatch, white noise' },
    seoDescription: {
      en: 'A clock, countdown, stopwatch and pomodoro timer, plus white noise, ambient sound, guided breathing and a metronome — free in your browser.',
      id: 'Jam, hitung mundur, stopwatch, dan timer pomodoro, plus white noise, suara ambient, meditasi, dan metronom — gratis di browser Anda.',
    },
    groups: [
      g('time', 'Time', 'Waktu', [
        a('clock', 'Clock', 'Jam', false),
        a('countdown', 'Countdown', 'Hitung mundur', false),
        a('time-calculator', "Hours & work time", "Selisih jam & jam kerja", false),
        a('timer-stopwatch', 'Timer & stopwatch', 'Timer & stopwatch', false),
        a('pomodoro-timer', 'Pomodoro', 'Pomodoro', false),
      ]),
      g('focus', 'Focus & calm', 'Fokus & tenang', [
        a('white-noise', 'White noise', 'White noise', false),
        a('sleep-calculator', "Bedtime & sleep cycles", "Jam tidur & siklus tidur", false),
        a('ambient-generator', 'Ambient sound', 'Suara ambient', false),
        a('meditation-session', 'Meditation', 'Meditasi', false),
        a('metronome', 'Metronome', 'Metronom', false),
        a('tes-kraepelin', 'Kraepelin & Pauli test practice', 'Latihan tes Kraepelin & Pauli', false),
      ]),
    ],
  },
];

/** Tools that fit no object or task: reachable from the All tools page only. Keep short. */
export const ALL_TOOLS_ONLY: string[] = ['legacy-letter', 'ghost-backup', 'emergency-medical-card'];

const bySlug = new Map([...objects, ...tasks].map(o => [o.slug, o]));

export function getObjectOrTask(slug: string): ObjectDef | undefined {
  return bySlug.get(slug);
}

export function objectForCategory(c: Category): ObjectDef | undefined {
  return [...objects, ...tasks].find(o => o.category === c);
}
