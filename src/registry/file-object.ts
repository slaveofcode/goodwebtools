/**
 * Which homepage object a dropped file belongs to (an object slug from
 * registry/objects), or null when we can't tell. The extension is checked first
 * because browsers report e.g. .csv as text/csv, which belongs under spreadsheet.
 */
const BY_EXT: Record<string, string> = {
  pdf: 'pdf',
  docx: 'word', doc: 'word', odt: 'word', rtf: 'word', pages: 'word', pptx: 'word', ppt: 'word', odp: 'word', key: 'word', epub: 'word',
  xlsx: 'spreadsheet', xls: 'spreadsheet', csv: 'spreadsheet', ods: 'spreadsheet', tsv: 'spreadsheet', numbers: 'spreadsheet',
  zip: 'files', '7z': 'files', rar: 'files', tar: 'files', gz: 'files', tgz: 'files', bz2: 'files', xz: 'files',
  ttf: 'files', otf: 'files', woff: 'files', woff2: 'files', eml: 'files', dcm: 'files', ged: 'files', stl: 'files', glb: 'files', gltf: 'files', obj: 'files',
  heic: 'image', heif: 'image', cr2: 'image', cr3: 'image', nef: 'image', arw: 'image', dng: 'image', raf: 'image', orf: 'image', rw2: 'image',
  jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image', bmp: 'image', avif: 'image', tif: 'image', tiff: 'image', svg: 'image',
  // (.ts is left out on purpose: it is as often an MPEG-TS video as TypeScript; the MIME type decides.)
  mp4: 'video', mov: 'video', webm: 'video', mkv: 'video', avi: 'video', m4v: 'video', m3u8: 'video',
  mp3: 'audio', wav: 'audio', m4a: 'audio', ogg: 'audio', flac: 'audio', aac: 'audio', opus: 'audio',
  json: 'code', yaml: 'code', yml: 'code', xml: 'code', toml: 'code', sql: 'code', js: 'code', css: 'code', html: 'code', jsonl: 'code',
  txt: 'text', md: 'text',
};

const BY_MIME_PREFIX: [string, string][] = [
  ['image/', 'image'], ['video/', 'video'], ['audio/', 'audio'], ['text/', 'text'],
];

export function objectForFile(name: string, type: string): string | null {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  if (ext && BY_EXT[ext]) return BY_EXT[ext];
  const mime = type.toLowerCase();
  if (mime === 'application/pdf') return 'pdf';
  for (const [prefix, slug] of BY_MIME_PREFIX) if (mime.startsWith(prefix)) return slug;
  return null;
}
