import type { Lang } from './config';

/**
 * Shell / common UI strings, per language. Page-level content authored elsewhere
 * (tool SEO copy in registry/tool-seo, category copy in registry/categories). Use
 * `t(lang, key, vars)` — {name}-style placeholders are interpolated.
 */
type Dict = Record<string, string>;

const en: Dict = {
  'home.title': 'GoodWebTools — Free Privacy-First Browser Tools',
  'home.metaDescription': '{n} free online tools that run entirely in your browser — PDF, image, file, developer, and media utilities. No uploads, no sign-up, works offline. Your files never leave your device.',
  'home.lead': 'Privacy-first client-side utilities. {n} tools — everything runs in your browser.',
  'home.searchHint': 'Press {kbd} to search tools',
  'home.question': 'What do you want to work on?',
  'home.pick': 'Pick what you have',
  'home.orDo': 'Or do something',
  'home.seeAll': 'See all {n} tools',
  'home.drop': 'Drop a file here or click to choose',
  'home.dropMobile': 'Choose a file',
  'home.dropPrivate': "We'll show what you can do with it. It stays on your device.",
  'home.dropUnknown': "We can't tell what {name} is. Pick below what you have.",
  'home.objectsList': 'What you can work on',
  'home.dropBusy': 'Getting your file ready…',
  'nav.home': 'Home',
  'a11y.breadcrumb': 'Breadcrumb',
  'share.label': 'Share',
  'tool.howTo': 'How to use {name}',
  'tool.faq': 'Frequently asked questions',
  'tool.related': 'Related {category} tools',
  'category.heading': '{category} Tools',
  'category.freePrivate': '{category} Tools — Free & Private',
  'category.clickInfo': '{n} feature · click one to see its properties. ',
  'category.other': 'Other tool categories',
  'allTools.title': 'All {n} free browser tools',
  'allTools.heading': 'All tools',
  'allTools.metaDescription': 'Every one of our {n} free tools in one place, grouped by category — PDF, image, documents, developer, media and more. All run in your browser; nothing is uploaded.',
  'object.filter': 'Filter these options',
  'object.got': 'Got {name}. Pick what to do.',
  'object.gotMany': 'Got {name} and {n} more. Pick what to do.',
  'object.otherFile': 'These start from a different file',
  'object.notHere': 'Not here? See all tools',
  'object.startFromFile': 'Or start from what you have',
  'object.noMatch': 'Nothing matches. Try another word, or see all tools.',
  'lang.switch': 'Language',
};

const id: Dict = {
  'home.title': 'GoodWebTools — Tool Browser Gratis yang Mengutamakan Privasi',
  'home.metaDescription': '{n} tool online gratis yang berjalan sepenuhnya di browser Anda — utilitas PDF, gambar, berkas, pengembang, dan media. Tanpa unggahan, tanpa pendaftaran, bekerja offline. Berkas Anda tidak pernah meninggalkan perangkat.',
  'home.lead': 'Perkakas sisi-klien yang mengutamakan privasi. {n} tool — semuanya berjalan di browser Anda.',
  'home.searchHint': 'Tekan {kbd} untuk mencari tool',
  'home.question': 'Mau mengerjakan apa?',
  'home.pick': 'Pilih yang Anda punya',
  'home.orDo': 'Atau lakukan sesuatu',
  'home.seeAll': 'Lihat semua {n} tool',
  'home.drop': 'Taruh berkas di sini atau klik untuk memilih',
  'home.dropMobile': 'Pilih berkas',
  'home.dropPrivate': 'Kami tunjukkan apa yang bisa dilakukan. Berkas tetap di perangkat Anda.',
  'home.dropUnknown': 'Kami tidak tahu jenis berkas {name}. Pilih di bawah yang Anda punya.',
  'home.objectsList': 'Yang bisa Anda kerjakan',
  'home.dropBusy': 'Menyiapkan berkas Anda…',
  'nav.home': 'Beranda',
  'a11y.breadcrumb': 'Remah roti',
  'share.label': 'Bagikan',
  'tool.howTo': 'Cara menggunakan {name}',
  'tool.faq': 'Pertanyaan yang sering diajukan',
  'tool.related': 'Tool {category} lainnya',
  'category.heading': 'Tool {category}',
  'category.freePrivate': 'Tool {category} — Gratis & Privat',
  'category.clickInfo': '{n} fitur · klik salah satu untuk melihat propertinya. ',
  'category.other': 'Kategori tool lainnya',
  'allTools.title': 'Semua {n} tool browser gratis',
  'allTools.heading': 'Semua tool',
  'allTools.metaDescription': 'Semua {n} tool gratis kami di satu tempat, dikelompokkan per kategori — PDF, gambar, dokumen, pengembang, media, dan lainnya. Semua berjalan di browser Anda; tanpa unggahan.',
  'object.filter': 'Saring pilihan ini',
  'object.got': '{name} siap. Pilih mau diapakan.',
  'object.gotMany': '{name} dan {n} lainnya siap. Pilih mau diapakan.',
  'object.otherFile': 'Yang ini mulai dari berkas lain',
  'object.notHere': 'Tidak ada? Lihat semua tool',
  'object.startFromFile': 'Atau mulai dari yang Anda punya',
  'object.noMatch': 'Tidak ada yang cocok. Coba kata lain, atau lihat semua tool.',
  'lang.switch': 'Bahasa',
};

const dicts: Record<Lang, Dict> = { en, id };

export function t(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  let s = dicts[lang]?.[key] ?? dicts.en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
