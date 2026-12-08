/**
 * Executor registry for the model-backed agent (Sub-project B). Each entry maps
 * a GWT tool to a headless `execute()` that wraps the tool's existing (tested)
 * pure lib, plus a `match()` used to scope which tools the model may call for a
 * request — so a tiny model can't mis-pick. Tools without an executor are
 * "open-mode" (the agent opens their page pre-filled instead).
 *
 * Set: text tools, image-compress, and the ffmpeg media tools (video/audio
 * compress-to-size and audio/video trim) backed by src/tools/media/encode.lib.
 */
import { getToolById } from '@/registry/tools';
import { expandIndonesian } from './router.lib';

export interface FileSpec { key: string; accept: string; label: string }
export interface ParamSpec { key: string; type: 'number' | 'string'; label: string; default?: string | number }
export interface ExecResult { text?: string; blob?: Blob; filename?: string; dataUrl?: string }
export interface AgentExecutor {
  /** Unique function name the model calls. Usually a registry tool id, but for a
   *  headless op with no dedicated page it's a standalone name + a `page` ref. */
  toolId: string;
  /** Registry tool this maps to (for the guard / an "open" link), when the
   *  function name isn't itself a real tool id. Defaults to toolId. */
  page?: string;
  description: string;
  match: (q: string) => boolean;
  files: FileSpec[];
  /** An optional variable-count file input (e.g. "merge these PDFs"). */
  multiFile?: FileSpec;
  params: ParamSpec[];
  execute: (
    inputs: { files: Record<string, File>; params: Record<string, string | number>; fileList?: File[] },
    onProgress?: (p: number, note?: string) => void,
  ) => Promise<ExecResult>;
}

const re = (r: RegExp) => (q: string) => r.test(q);

/** Human-friendly byte size: KB under 1 MB (so a small output never reads "0 MB"), MB above. */
/** The media engine that ran, appended to an action's result text. */
function withMode(text: string, engine: 'mediabunny' | 'ffmpeg'): string {
  return `${text} (${engine === 'mediabunny' ? 'fast mode' : 'compatibility mode'})`;
}

/** Media actions run like their tool pages: fast engine first, ffmpeg.wasm as fallback. */
async function mediaRunner() {
  const [{ runWithFallback }, mb] = await Promise.all([import('@/tools/media/run-media.lib'), import('@/tools/media/mb-media.lib')]);
  return { runWithFallback, mb, signal: new AbortController().signal };
}
const extOf = (f: File) => (f.name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();

export function humanSize(bytes: number): string {
  const kb = bytes / 1024;
  return kb >= 1024 ? `${Math.round((kb / 1024) * 10) / 10} MB` : `${Math.max(1, Math.round(kb))} KB`;
}

export const AGENT_EXECUTORS: AgentExecutor[] = [
  {
    toolId: 'base64', description: 'Encode or decode Base64 text', match: re(/base64|b64/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'Text' }],
    execute: async ({ params }) => {
      const { encodeBase64 } = await import('@/tools/dev/base64.lib');
      return { text: encodeBase64(String(params.text ?? '')) };
    },
  },
  {
    toolId: 'json-format', description: 'Format / prettify / validate JSON text', match: re(/json.*(format|pretty|beautif|indent|valid|lint)|(format|pretty|beautif|prettify).*json/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'JSON' }],
    execute: async ({ params }) => {
      try { return { text: JSON.stringify(JSON.parse(String(params.text ?? '')), null, 2) }; }
      catch (e) { throw new Error('invalid JSON: ' + (e as Error).message); }
    },
  },
  {
    toolId: 'url-encode', description: 'URL-encode or URL-decode text (pass mode "encode" or "decode")',
    match: re(/url ?(encode|decode|escape|unescape)|(encode|decode|escape).*url|percent.?encod/i),
    files: [], params: [
      { key: 'text', type: 'string', label: 'Text' },
      { key: 'mode', type: 'string', label: 'encode or decode', default: 'encode' },
    ],
    execute: async ({ params }) => {
      const text = String(params.text ?? '');
      const mode = String(params.mode ?? 'encode').toLowerCase();
      return { text: mode.startsWith('dec') ? decodeURIComponent(text) : encodeURIComponent(text) };
    },
  },
  {
    toolId: 'slugify', description: 'Turn text into a URL-friendly slug', match: re(/slug(ify)?|url.?friendly|make.*slug/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'Text' }],
    execute: async ({ params }) => {
      const { slugify } = await import('@/tools/dev/slugify.lib');
      return { text: slugify(String(params.text ?? '')) };
    },
  },
  {
    toolId: 'jwt-decode', description: 'Decode a JWT into its header and payload JSON', match: re(/\bjwt\b|json web token|decode.*token/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'JWT token' }],
    execute: async ({ params }) => {
      const { decodeJwt } = await import('@/tools/dev/jwt.lib');
      const { header, payload } = decodeJwt(String(params.text ?? ''));
      return { text: `Header:\n${header}\n\nPayload:\n${payload}` };
    },
  },
  {
    toolId: 'lorem-ipsum', description: 'Generate placeholder lorem-ipsum text', match: re(/lorem|ipsum|placeholder text|dummy text|filler text/i),
    files: [], params: [
      { key: 'count', type: 'number', label: 'How many', default: 3 },
      { key: 'unit', type: 'string', label: 'words / sentences / paragraphs', default: 'paragraphs' },
    ],
    execute: async ({ params }) => {
      const { generateLorem } = await import('@/tools/dev/lorem.lib');
      const unit = ['words', 'sentences', 'paragraphs'].includes(String(params.unit)) ? String(params.unit) as 'words' | 'sentences' | 'paragraphs' : 'paragraphs';
      return { text: generateLorem({ count: Number(params.count) || 3, unit }) };
    },
  },
  {
    toolId: 'case-converter', description: 'Change text case (upper, lower, title, sentence, camel, pascal, snake, kebab, constant)',
    match: re(/(upper|lower|title|sentence|camel|pascal|snake|kebab|constant).?case|convert.*case|change.*case|capitali[sz]e/i),
    files: [], params: [
      { key: 'text', type: 'string', label: 'Text' },
      { key: 'style', type: 'string', label: 'Case style', default: 'title' },
    ],
    execute: async ({ params }) => {
      const t = await import('@/tools/dev/text.lib');
      const map: Record<string, (s: string) => string> = {
        upper: t.toUpper, lower: t.toLower, title: t.titleCase, sentence: t.sentenceCase,
        camel: t.camelCase, pascal: t.pascalCase, snake: t.snakeCase, kebab: t.kebabCase, constant: t.constantCase,
      };
      const fn = map[String(params.style ?? 'title').toLowerCase()] ?? t.titleCase;
      return { text: fn(String(params.text ?? '')) };
    },
  },
  {
    toolId: 'color-convert', description: 'Convert a color between HEX, RGB and HSL', match: re(/color.*(convert|hex|rgb|hsl)|(convert|to).*(hex|rgb|hsl)|#[0-9a-f]{3,8}\b/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'Color (e.g. #3366ff or rgb(51,102,255))' }],
    execute: async ({ params }) => {
      const { parseColor, toHex, toHsl } = await import('@/tools/dev/color.lib');
      const rgb = parseColor(String(params.text ?? '').trim());
      if (!rgb) throw new Error('could not parse that color');
      return { text: `HEX: ${toHex(rgb)}\nRGB: rgb(${rgb.r}, ${rgb.g}, ${rgb.b})\nHSL: ${toHsl(rgb)}` };
    },
  },
  {
    toolId: 'timestamp', description: 'Convert a Unix timestamp or date to a readable date (and back)', match: re(/unix ?time|timestamp|epoch|\bto date\b|convert.*(time|date)/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'Timestamp or date' }],
    execute: async ({ params }) => {
      const { parseTimestamp } = await import('@/tools/dev/timestamp.lib');
      const d = parseTimestamp(String(params.text ?? '').trim());
      if (!d) throw new Error('could not parse that timestamp or date');
      return { text: `ISO: ${d.toISOString()}\nUnix (s): ${Math.floor(d.getTime() / 1000)}\nLocal: ${d.toString()}` };
    },
  },
  {
    toolId: 'csv-json', description: 'Convert between CSV and JSON (auto-detects the direction)', match: re(/csv.*(json|convert)|json.*(csv|convert)|csv ?(to|2) ?json|json ?(to|2) ?csv/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'CSV or JSON' }],
    execute: async ({ params }) => {
      const { csvToJson, jsonToCsv } = await import('@/tools/dev/csv.lib');
      const text = String(params.text ?? '').trim();
      const isJson = text.startsWith('[') || text.startsWith('{');
      return { text: isJson ? jsonToCsv(text) : csvToJson(text) };
    },
  },
  {
    // Match only a real base CONVERSION — NOT "base64" (which is the base64 tool);
    // "base ?\d+" alone caught "base64" and polluted the scope.
    toolId: 'base-convert', description: 'Convert a number between numeric bases 2–36 (pass from and to, e.g. 2, 10, 16)',
    match: re(/\bto\s+base[- ]?\d+\b|\bbase[- ]?\d+\s+to\b|\bin\s+base[- ]?\d+\b|\bradix\b|\bnumber base\b|convert.*\b(binary|octal|hexadecimal)\b|\b(binary|octal|hexadecimal)\b.*\bconvert\b/i),
    files: [], params: [
      { key: 'value', type: 'string', label: 'Number' },
      { key: 'from', type: 'number', label: 'From base (2–36)', default: 10 },
      { key: 'to', type: 'number', label: 'To base (2–36)', default: 16 },
    ],
    execute: async ({ params }) => {
      const { parseInBase } = await import('@/tools/dev/base-convert.lib');
      const from = Number(params.from) || 10;
      const to = Number(params.to) || 16;
      if (from < 2 || from > 36 || to < 2 || to > 36) throw new Error('bases must be between 2 and 36');
      const n = parseInBase(String(params.value ?? '').trim(), from);
      if (n === null) throw new Error(`"${params.value}" is not a valid base-${from} number`);
      return { text: n.toString(to) };
    },
  },
  {
    toolId: 'url-cleaner', description: 'Strip tracking parameters (utm_*, fbclid…) from a URL', match: re(/clean.*url|remove.*(tracking|utm)|strip.*(param|tracking)|utm_/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'URL' }],
    execute: async ({ params }) => {
      const { cleanUrl } = await import('@/tools/dev/url-clean.lib');
      const r = cleanUrl(String(params.text ?? '').trim());
      if (!r.valid) throw new Error('that does not look like a URL');
      return { text: r.removed.length ? `${r.clean}\n\nRemoved: ${r.removed.join(', ')}` : `${r.clean}\n\n(no tracking params found)` };
    },
  },
  {
    toolId: 'password-gen', description: 'Generate a strong random password (optional length)', match: re(/password|passphrase|random ?pass|generate.*pass/i),
    files: [], params: [{ key: 'length', type: 'number', label: 'Length', default: 16 }],
    execute: async ({ params }) => {
      const { generatePassword } = await import('@/tools/dev/password.lib');
      const length = Math.max(6, Math.min(128, Number(params.length) || 16));
      return { text: generatePassword({ length, enabled: { lowercase: true, uppercase: true, numbers: true, symbols: true }, avoidAmbiguous: true, minNumbers: 1, minSpecial: 1 }) };
    },
  },
  {
    toolId: 'html-markdown', description: 'Convert between HTML and Markdown (auto-detects the direction)', match: re(/html.*(markdown|md)|(markdown|md).*html|html ?(to|2) ?md|md ?(to|2) ?html/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'HTML or Markdown' }],
    execute: async ({ params }) => {
      const { htmlToMarkdown, markdownToHtml } = await import('@/tools/dev/htmlmd.lib');
      const text = String(params.text ?? '');
      const looksHtml = /<[a-z!][\s\S]*>/i.test(text);
      return { text: looksHtml ? await htmlToMarkdown(text) : await markdownToHtml(text) };
    },
  },
  {
    toolId: 'terbilang', description: 'Spell out a number in Indonesian words (terbilang)', match: re(/terbilang|angka.*(huruf|kata)|spell.*number|number.*(indonesian )?words/i),
    files: [], params: [{ key: 'value', type: 'number', label: 'Number' }],
    execute: async ({ params }) => {
      const { terbilang } = await import('@/tools/dev/terbilang.lib');
      const n = Number(params.value);
      if (!Number.isFinite(n)) throw new Error('give me a number to spell out');
      return { text: terbilang(n) };
    },
  },
  {
    toolId: 'json-toml', description: 'Convert between JSON and TOML (auto-detects the direction)', match: re(/\btoml\b/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'JSON or TOML' }],
    execute: async ({ params }) => {
      const { jsonToToml, tomlToJson } = await import('@/tools/dev/toml.lib');
      const text = String(params.text ?? '').trim();
      const isJson = text.startsWith('{') || text.startsWith('[');
      return { text: isJson ? jsonToToml(text) : tomlToJson(text) };
    },
  },
  {
    toolId: 'cron-expression', description: 'Turn a plain-English schedule into a cron expression', match: re(/\bcron(tab| ?expression| ?job)?\b|schedule.*cron/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'Schedule (e.g. every Monday at 9am)' }],
    execute: async ({ params }) => {
      const { naturalToCron } = await import('@/tools/dev/cron-natural.lib');
      const r = naturalToCron(String(params.text ?? '').trim());
      if (!r.ok) throw new Error(r.error);
      return { text: r.expr };
    },
  },
  {
    toolId: 'http-status', description: 'Explain an HTTP status code', match: re(/http ?status|status ?code|http \d{3}|what.*\bhttp\b/i),
    files: [], params: [{ key: 'value', type: 'number', label: 'HTTP status code' }],
    execute: async ({ params }) => {
      const { statusByCode } = await import('@/tools/dev/http-status.lib');
      const s = statusByCode(Number(params.value));
      if (!s) throw new Error(`no such HTTP status: ${params.value}`);
      return { text: `${s.code} ${s.name}\n${s.description}` };
    },
  },
  {
    toolId: 'mime-lookup', description: 'Look up the MIME type for a file extension', match: re(/mime|content.?type/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'File extension (e.g. .webp)' }],
    execute: async ({ params }) => {
      const { byExtension } = await import('@/tools/dev/mime.lib');
      const ext = String(params.text ?? '').trim().replace(/^\./, '');
      const hits = byExtension(ext);
      if (!hits.length) throw new Error(`no MIME type found for ".${ext}"`);
      return { text: hits.map(h => `.${h.ext} → ${h.mime} (${h.name})`).join('\n') };
    },
  },
  {
    toolId: 'sql-format', description: 'Format / prettify a SQL query', match: re(/sql.*(format|pretty|beautif|indent)|format.*sql/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'SQL' }],
    execute: async ({ params }) => {
      const { formatSql, DEFAULT_OPTIONS } = await import('@/tools/dev/sql-format.lib');
      return { text: formatSql(String(params.text ?? ''), DEFAULT_OPTIONS) };
    },
  },
  {
    toolId: 'fancy-text', description: 'Turn text into fancy Unicode styles (𝓼𝓬𝓻𝓲𝓹𝓽, 𝔤𝔬𝔱𝔥𝔦𝔠, ⓑⓤⓑⓑⓛⓔ…)', match: re(/fancy ?text|unicode.*(text|font|style)|stylish text|cool text/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'Text' }],
    execute: async ({ params }) => {
      const { allStyles } = await import('@/tools/dev/fancytext.lib');
      return { text: allStyles(String(params.text ?? '')).map(s => `${s.label}: ${s.output}`).join('\n') };
    },
  },
  {
    toolId: 'braille-converter', description: 'Convert text to Braille', match: re(/braille/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'Text' }],
    execute: async ({ params }) => {
      const { toBraille } = await import('@/tools/dev/braille.lib');
      return { text: toBraille(String(params.text ?? '')) };
    },
  },
  {
    toolId: 'cidr-calculator', description: 'Calculate the range, netmask and host count for a CIDR/subnet', match: re(/cidr|subnet|netmask|ip ?(range|block)/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'CIDR (e.g. 192.168.1.0/24)' }],
    execute: async ({ params }) => {
      const { parseCidrAny } = await import('@/tools/dev/cidr.lib');
      return { text: JSON.stringify(parseCidrAny(String(params.text ?? '').trim()), null, 2) };
    },
  },
  {
    toolId: 'nik-decoder', description: 'Decode an Indonesian NIK (KTP number) into province, gender and birth date', match: re(/\bnik\b|nomor induk|\bktp\b/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'NIK (16 digits)' }],
    execute: async ({ params }) => {
      const { parseNik } = await import('@/tools/dev/nik.lib');
      const r = parseNik(String(params.text ?? '').trim(), new Date().getFullYear());
      return {
        text: r.valid
          ? `Valid NIK\nProvince: ${r.province}\nGender: ${r.gender}\nBirth date: ${r.birthDateISO ?? 'unknown'}\nSerial: ${r.serial}`
          : `Invalid NIK: ${r.issues.join(', ') || 'unknown reason'}`,
      };
    },
  },
  {
    toolId: 'npwp-validator', description: 'Validate and format an Indonesian NPWP (tax id)', match: re(/\bnpwp\b/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'NPWP' }],
    execute: async ({ params }) => {
      const { analyzeNpwp } = await import('@/tools/dev/npwp.lib');
      return { text: JSON.stringify(analyzeNpwp(String(params.text ?? '').trim()), null, 2) };
    },
  },
  {
    toolId: 'contrast-checker', description: 'Check the WCAG contrast ratio between two colors', match: re(/contrast.*(ratio|check|wcag)|wcag|color.*contrast/i),
    files: [], params: [
      { key: 'fg', type: 'string', label: 'Foreground color' },
      { key: 'bg', type: 'string', label: 'Background color' },
    ],
    execute: async ({ params }) => {
      const { parseColor, contrastRatio, wcagLevels } = await import('@/tools/dev/contrast.lib');
      const a = parseColor(String(params.fg ?? '').trim());
      const b = parseColor(String(params.bg ?? '').trim());
      if (!a || !b) throw new Error('could not parse one of the colors');
      const ratio = contrastRatio(a, b);
      const w = wcagLevels(ratio);
      return { text: `Contrast ratio: ${ratio.toFixed(2)}:1\nNormal text — AA: ${w.normalAA ? 'pass' : 'fail'}, AAA: ${w.normalAAA ? 'pass' : 'fail'}\nLarge text — AA: ${w.largeAA ? 'pass' : 'fail'}, AAA: ${w.largeAAA ? 'pass' : 'fail'}` };
    },
  },
  {
    toolId: 'emoji-picker', description: 'Search for emoji by keyword', match: re(/emoji/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'Search (e.g. smile, heart)' }],
    execute: async ({ params }) => {
      const { searchGlyphs } = await import('@/tools/dev/emoji.lib');
      const hits = searchGlyphs(String(params.text ?? '').trim());
      if (!hits.length) throw new Error('no emoji found for that');
      return { text: hits.slice(0, 30).map(g => `${g.char} ${g.name}`).join('\n') };
    },
  },
  {
    toolId: 'regex-tester', description: 'Test a regular expression against some text', match: re(/regex|regular expression|test.*pattern/i),
    files: [], params: [
      { key: 'pattern', type: 'string', label: 'Regex pattern' },
      { key: 'flags', type: 'string', label: 'Flags (e.g. g, i)', default: 'g' },
      { key: 'text', type: 'string', label: 'Text to test against' },
    ],
    execute: async ({ params }) => {
      const { runRegex } = await import('@/tools/dev/regex.lib');
      return { text: JSON.stringify(runRegex(String(params.pattern ?? ''), String(params.flags ?? 'g'), String(params.text ?? '')), null, 2) };
    },
  },
  {
    toolId: 'text-diff', description: 'Show a line-by-line diff between two texts', match: re(/\bdiff\b|compare.*(text|two)|text.*diff/i),
    files: [], params: [
      { key: 'a', type: 'string', label: 'First text' },
      { key: 'b', type: 'string', label: 'Second text' },
    ],
    execute: async ({ params }) => {
      const { diffLines } = await import('@/tools/dev/diff.lib');
      const rows = diffLines(String(params.a ?? '').split('\n'), String(params.b ?? '').split('\n'));
      return { text: rows.map(r => `[${r.type}] ${r.text}`).join('\n') };
    },
  },
  {
    toolId: 'text-encrypt', description: 'Encrypt or decrypt text with a password (pass mode "encrypt"/"decrypt")', match: re(/\bencrypt\b|\bdecrypt\b|cipher|password.?protect|secret message/i),
    files: [], params: [
      { key: 'text', type: 'string', label: 'Text' },
      { key: 'password', type: 'string', label: 'Password' },
      { key: 'mode', type: 'string', label: 'encrypt or decrypt', default: 'encrypt' },
    ],
    execute: async ({ params }) => {
      const { encryptText, decryptText } = await import('@/tools/dev/textcrypt.lib');
      const mode = String(params.mode ?? 'encrypt').toLowerCase();
      const text = String(params.text ?? '');
      const pw = String(params.password ?? '');
      return { text: mode.startsWith('dec') ? await decryptText(text, pw) : await encryptText(text, pw) };
    },
  },
  {
    toolId: 'vcard-csv', description: 'Convert between vCard (.vcf) contacts and CSV (auto-detects direction)', match: re(/vcard|\bvcf\b|contact.*(csv|card|export)/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'vCard or CSV' }],
    execute: async ({ params }) => {
      const { parseVcards, contactsToCsv, csvToContacts, buildVcards } = await import('@/tools/dev/vcard.lib');
      const text = String(params.text ?? '').trim();
      return { text: /begin:vcard/i.test(text) ? contactsToCsv(parseVcards(text)) : buildVcards(csvToContacts(text)) };
    },
  },
  {
    toolId: 'csv-dedupe', page: 'csv-json', description: 'Remove duplicate rows from a CSV file',
    match: re(/(dedup|de-?dup|duplicate|redundant|unique).*(csv|rows?|records?|data)|(csv|rows?|records?).*(dedup|duplicate|redundant|unique)|remove.*(duplicate|redundant).*(row|csv|record|line)/i),
    files: [{ key: 'file', accept: '.csv,text/csv', label: 'CSV file' }], params: [],
    execute: async ({ files }) => {
      const { dedupeCsvRows } = await import('@/tools/documents/office.lib');
      const { csv, removed } = dedupeCsvRows(await files.file.text());
      return { blob: new Blob([csv], { type: 'text/csv' }), filename: 'deduped.csv', text: `removed ${removed} duplicate row${removed === 1 ? '' : 's'}` };
    },
  },
  {
    toolId: 'spreadsheet-convert', page: 'spreadsheet-viewer', description: 'Convert between CSV and Excel (.xlsx) — auto-detects the direction from the file',
    match: re(/csv.*(excel|xlsx|spread ?sheet|workbook)|(excel|xlsx|spread ?sheet|workbook).*(csv|convert)|convert.*(excel|xlsx|csv|spread ?sheet)|to ?(xlsx|excel)\b|xlsx ?(to|2) ?csv/i),
    files: [{ key: 'file', accept: '.csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', label: 'CSV or Excel file' }], params: [],
    execute: async ({ files }) => {
      const XLSX = await import('xlsx');
      const file = files.file;
      const isSheet = /\.(xlsx|xls|ods)$/i.test(file.name) || /sheet|excel/i.test(file.type);
      if (isSheet) {
        const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
        const name = wb.SheetNames[0];
        const csv = XLSX.utils.sheet_to_csv(wb.Sheets[name]);
        return { blob: new Blob([csv], { type: 'text/csv' }), filename: 'sheet.csv', text: `converted "${name}" to CSV` };
      }
      const { parseCsv } = await import('@/tools/dev/csv.lib');
      const ws = XLSX.utils.aoa_to_sheet(parseCsv(await file.text()));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
      const out = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
      return { blob: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename: 'workbook.xlsx', text: 'converted to Excel (.xlsx)' };
    },
  },
  {
    toolId: 'word-count', page: 'word-counter', description: 'Count words, characters, sentences and reading time of text',
    match: re(/word ?count|count.*(words|characters)|how many words|character count|text stat|reading time/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'Text' }],
    execute: async ({ params }) => {
      const { countText } = await import('@/tools/dev/text.lib');
      const s = countText(String(params.text ?? ''));
      return { text: `Words: ${s.words}\nCharacters: ${s.characters} (${s.charactersNoSpaces} without spaces)\nSentences: ${s.sentences}\nParagraphs: ${s.paragraphs}\nLines: ${s.lines}\nReading time: ~${s.readingMinutes} min` };
    },
  },
  {
    // v3 data interpreter: peek the schema so the model writes a correct transform.
    toolId: 'peek-data', page: 'csv-json',
    description: "Preview a data file's shape (dimensions + first rows). Call this FIRST when the user wants to clean/filter/reshape a data file, so you can see the columns before writing a transform.",
    match: re(/(peek|preview|inspect|look at|show me|what.?s? in).*(data|csv|file|rows?|columns?)|what columns/i),
    files: [{ key: 'file', accept: '.csv,.tsv,.txt,.json,text/*', label: 'Data file' }], params: [],
    execute: async ({ files }) => {
      const { peekData } = await import('@/tools/documents/data-run.lib');
      return { text: peekData(await files.file.text()) };
    },
  },
  {
    toolId: 'run-on-data', page: 'code-scratchpad',
    description: "Transform a data file by writing JavaScript. YOU write JS in `code` that reads the file's text as `input` and returns the result (assign to `output` or return it). Helpers: parseCSV(text)->rows[][], toCSV(rows)->text, JSON. Runs in a no-network sandbox. Call peek-data first to see the columns. CSV output chains to spreadsheet-convert for Excel.",
    match: re(/(clean|filter|dedup|deduplicate|sort|pivot|group|reshape|transform|process|extract|merge|remove|summari[sz]e|aggregate).*(csv|data|rows?|records?|file|columns?|json)|(csv|data|rows?|spreadsheet|json).*(clean|filter|dedup|sort|pivot|group|reshape|transform|process|extract|remove|aggregate)/i),
    files: [{ key: 'file', accept: '.csv,.tsv,.txt,.json,text/*', label: 'Data file' }],
    params: [{ key: 'code', type: 'string', label: 'JavaScript transform (reads `input`, returns the output text)' }],
    execute: async ({ files, params }, onProgress) => {
      const { runDataCode } = await import('@/tools/documents/data-run.lib');
      const { extractCode } = await import('@/tools/image/canvas-run.lib');
      const code = extractCode(String(params.code ?? ''));
      if (!code) throw new Error('no transform code — write JS that reads `input` and returns the result');
      onProgress?.(0.3);
      const out = await runDataCode(code, await files.file.text());
      const isJson = out.trim().startsWith('{') || out.trim().startsWith('[');
      return { blob: new Blob([out], { type: isJson ? 'application/json' : 'text/csv' }), filename: isJson ? 'output.json' : 'output.csv', text: `transformed the data (${out.length} chars)` };
    },
  },
  {
    toolId: 'pdf-compress', description: 'Compress / shrink a PDF file', match: re(/(compress|shrink|reduce|smaller|optimi[sz]e).*pdf|pdf.*(compress|shrink|reduce|smaller|size)/i),
    files: [{ key: 'file', accept: '.pdf,application/pdf', label: 'PDF' }], params: [],
    execute: async ({ files }) => {
      const { compressPdf } = await import('@/tools/pdf/mupdf.client');
      const blob = await compressPdf(files.file);
      return { blob, filename: 'compressed.pdf', text: `compressed to ${Math.round(blob.size / 1024)} KB` };
    },
  },
  {
    toolId: 'pdf-to-pdfa', description: 'Convert a PDF to PDF/A (archival PDF) with Ghostscript — level 1b, 2b or 3b',
    match: re(/pdf\s*\/\s*a\b|pdf-a\b|\bpdfa\b|archiv(al|e|ing).*pdf|pdf.*archiv(al|e|ing)/i),
    files: [{ key: 'file', accept: '.pdf,application/pdf', label: 'PDF' }],
    params: [{ key: 'level', type: 'string', label: 'PDF/A level (1b/2b/3b)', default: '2b' }],
    execute: async ({ files, params }, onProgress) => {
      const { pdfaArgs, PDFA_LEVELS } = await import('@/tools/pdf/ghostscript.lib');
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const { checkInputSize, safeName } = await import('@/services/unkernel/engine.lib');
      const { isMobileDevice } = await import('@/tools/media/run-media.lib');
      const file = files.file;
      const raw = String(params.level ?? '2b').toLowerCase().replace(/^pdf\/?a-?/, '');
      const level = PDFA_LEVELS.find(l => l === raw || l[0] === raw);
      if (!level) throw new Error(`unsupported level "${params.level}" — use ${PDFA_LEVELS.join(', ')}`);
      const tooBig = checkInputSize(file.size, isMobileDevice());
      if (tooBig) throw new Error(tooBig);
      const inName = safeName(file.name);
      const { args, outName } = pdfaArgs(inName, level);
      onProgress?.(0.1, 'starting Linux');
      const engine = await getEngine();
      onProgress?.(0.5, 'converting with Ghostscript');
      const r = await runOrThrow(engine, 'gs', args, { files: { [inName]: new Uint8Array(await file.arrayBuffer()) }, outputs: [outName] });
      const out = r.files[outName];
      if (!out || out.length === 0) throw new Error('Ghostscript produced no output');
      return { blob: new Blob([out as BlobPart], { type: 'application/pdf' }), filename: outName, text: `converted to PDF/A-${level} — ${humanSize(out.length)}` };
    },
  },
  {
    toolId: 'pdf-rotate', description: 'Rotate every page of a PDF (90, 180 or 270 degrees)', match: re(/rotate.*pdf|pdf.*rotate|turn.*pdf/i),
    files: [{ key: 'file', accept: '.pdf,application/pdf', label: 'PDF' }],
    params: [{ key: 'degrees', type: 'number', label: 'Degrees (90/180/270)', default: 90 }],
    execute: async ({ files, params }) => {
      const { rotatePdf } = await import('@/tools/pdf/mupdf.client');
      const deg = Number(params.degrees) || 90;
      const blob = await rotatePdf(files.file, deg);
      return { blob, filename: 'rotated.pdf', text: `rotated by ${deg}°` };
    },
  },
  {
    toolId: 'pdf-split', description: 'Extract specific pages from a PDF (e.g. "1-3,5") into a new PDF', match: re(/(extract|split|get|keep|pull|take).*pages?.*pdf|pdf.*pages?.*(extract|split|keep)|split.*pdf|pdf.*split/i),
    files: [{ key: 'file', accept: '.pdf,application/pdf', label: 'PDF' }],
    params: [{ key: 'pages', type: 'string', label: 'Pages (e.g. 1-3,5)' }],
    execute: async ({ files, params }) => {
      const { extractPageList } = await import('@/tools/pdf/mupdf.client');
      const { parsePageRange } = await import('@/tools/pdf/pagerange.lib');
      const pages = parsePageRange(String(params.pages ?? ''));
      if (!pages.length) throw new Error('tell me which pages, e.g. "1-3,5"');
      const blob = await extractPageList(files.file, pages);
      return { blob, filename: 'pages.pdf', text: `extracted ${pages.length} page${pages.length === 1 ? '' : 's'}` };
    },
  },
  {
    toolId: 'pdf-merge', description: 'Merge several PDF files into one', match: re(/merge.*pdf|combine.*pdf|pdf.*(merge|combine)|join.*pdfs?/i),
    files: [], multiFile: { key: 'files', accept: '.pdf,application/pdf', label: 'PDFs to merge (pick 2 or more)' }, params: [],
    execute: async ({ fileList }) => {
      if (!fileList || fileList.length < 2) throw new Error('pick at least two PDFs to merge');
      const { mergePdfs } = await import('@/tools/pdf/mupdf.client');
      const blob = await mergePdfs(fileList);
      return { blob, filename: 'merged.pdf', text: `merged ${fileList.length} PDFs` };
    },
  },
  {
    toolId: 'hash-text', description: 'Hash text (SHA-256)', match: re(/\bhash\b|sha-?\d|md5|checksum|digest/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'Text' }],
    execute: async ({ params }) => {
      const { hashText } = await import('@/tools/dev/hash-text.lib');
      return { text: await hashText(String(params.text ?? ''), 'sha256') };
    },
  },
  {
    toolId: 'qr-gen', description: 'Make a QR code from text', match: re(/\bqr\b|qr ?code|barcode/i),
    files: [], params: [{ key: 'text', type: 'string', label: 'Text or URL' }],
    execute: async ({ params }) => {
      const text = String(params.text ?? '').trim();
      if (!text) throw new Error('nothing to encode — tell me the text or URL for the QR');
      const QRCode = (await import('qrcode')).default;
      return { dataUrl: await QRCode.toDataURL(text), filename: 'qr.png', text: 'made a QR code' };
    },
  },
  {
    // Generative: the model itself "draws" the icon/diagram by writing SVG markup;
    // we sanitize it and hand back a rendered, downloadable graphic. Mapped to the
    // real svg-viewer tool. Pass the full <svg>…</svg> in the `svg` arg.
    toolId: 'svg-viewer', description: 'Draw/create an SVG icon, logo, illustration, badge or simple diagram — YOU write the full <svg>…</svg> markup and pass it as "svg".',
    match: re(/\b(make|create|draw|generate|design|build|render)\b.*\b(icon|logo|svg|illustration|graphic|badge|emblem|diagram|flow ?chart|sketch|shape|avatar)\b|\bsvg\b.*(icon|logo|graphic|diagram|shape)/i),
    files: [], params: [{ key: 'svg', type: 'string', label: 'SVG markup (<svg>…</svg>)' }],
    execute: async ({ params }) => {
      const { sanitizeSvg, svgToDataUrl } = await import('@/tools/image/svg-gen.lib');
      const clean = sanitizeSvg(String(params.svg ?? ''));
      if (!clean) throw new Error('that was not valid SVG — write complete <svg>…</svg> markup');
      return { blob: new Blob([clean], { type: 'image/svg+xml' }), dataUrl: svgToDataUrl(clean), filename: 'graphic.svg', text: 'drew an SVG' };
    },
  },
  {
    // v2 code-canvas: the model writes JS that draws on a 2D `ctx`; it runs in a
    // locked-down Web Worker (no DOM, no network, hard timeout) → PNG. For charts,
    // procedural graphics, and pixel work SVG can't easily express.
    toolId: 'canvas-draw', page: 'whiteboard',
    description: 'Render anything on a 2D canvas by writing JavaScript. YOU write JS that draws on `ctx` (a CanvasRenderingContext2D of a `canvas`); it runs in a sandbox (no network) and returns a PNG. Use for charts, plots, procedural/pixel graphics.',
    match: re(/\b(draw|render|plot|paint|generate|make|create)\b.*\b(canvas|chart|graph|plot|pixel|procedural|pattern|fractal|bar ?chart|pie ?chart|line ?graph|histogram)\b|canvas.*(draw|render|code)|\bplot\b.*(data|points|function)/i),
    files: [], params: [
      { key: 'code', type: 'string', label: 'JavaScript that draws on `ctx`' },
      { key: 'width', type: 'number', label: 'Width px', default: 512 },
      { key: 'height', type: 'number', label: 'Height px', default: 512 },
    ],
    execute: async ({ params }) => {
      const { runCanvasCode, extractCode, blobToDataUrl } = await import('@/tools/image/canvas-run.lib');
      const code = extractCode(String(params.code ?? ''));
      if (!code) throw new Error('no drawing code — write JS that draws on `ctx`');
      const blob = await runCanvasCode(code, { width: Number(params.width) || 512, height: Number(params.height) || 512 });
      return { blob, dataUrl: await blobToDataUrl(blob), filename: 'canvas.png', text: 'rendered a canvas drawing' };
    },
  },
  {
    toolId: 'image-compress', description: 'Compress an image to a target size in KB',
    match: re(/(image|img|photo|pic(ture)?|jpe?g|png|webp).*(compress|small|reduce|shrink|kb|mb|size)|(compress|small|reduce|shrink).*(image|img|photo|pic(ture)?|jpe?g|png|webp)/i),
    files: [{ key: 'file', accept: 'image/*', label: 'Image' }],
    params: [{ key: 'targetKb', type: 'number', label: 'Target KB', default: 200 }],
    execute: async ({ files, params }) => {
      const { compressImageToTarget } = await import('@/tools/image/image-to-size.lib');
      const r = await compressImageToTarget(files.file, (Number(params.targetKb) || 200) * 1024, 'jpeg');
      return { blob: r.blob, filename: 'compressed.jpg', text: `compressed to ${Math.round(r.blob.size / 1024)} KB` };
    },
  },
  {
    toolId: 'image-convert', description: 'Convert an image to another format — png, jpg, or webp',
    match: re(/(convert|change|turn|export|save|transcode).*(image|img|photo|picture).*\b(png|jpe?g|webp|avif)\b|(image|img|photo|picture).*\b(to|into|as)\b.*\b(png|jpe?g|webp|avif)\b|\b(to|into|as) ?(png|jpe?g|webp|avif)\b/i),
    files: [{ key: 'file', accept: 'image/*', label: 'Image' }],
    params: [{ key: 'format', type: 'string', label: 'Format (png/jpg/webp)', default: 'webp' }],
    execute: async ({ files, params }) => {
      const { convertImage } = await import('@/tools/image/canvas.lib');
      const fmt = String(params.format ?? 'webp').toLowerCase().replace('jpeg', 'jpg');
      const mime = ({ png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif' } as Record<string, string>)[fmt] || 'image/webp';
      const blob = await convertImage(files.file, mime);
      return { blob, filename: `converted.${fmt}`, text: `converted to ${fmt.toUpperCase()} — ${Math.round(blob.size / 1024)} KB` };
    },
  },
  {
    toolId: 'raw-to-image', description: 'Convert a Camera RAW photo (DNG, ARW, CR2, CR3, NEF, ORF, RAF, RW2…) to JPG or PNG with LibRaw',
    match: re(/\braw\b.*(photo|image|picture|file)|camera raw|\.(dng|arw|cr2|cr3|nef|orf|raf|rw2)\b|\b(dng|arw|cr2|cr3|nef|orf|raf|rw2)\b/i),
    files: [{ key: 'file', accept: '.dng,.arw,.cr2,.cr3,.nef,.nrw,.orf,.raf,.rw2,.pef,.srw', label: 'RAW photo' }],
    params: [{ key: 'format', type: 'string', label: 'Format (jpg/png)', default: 'jpg' }],
    execute: async ({ files, params }, onProgress) => {
      const { dcrawArgs, decodePpm, encodeImageData, isRawName, rawOutName } = await import('@/tools/image/raw.lib');
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const { checkInputSize, safeName } = await import('@/services/unkernel/engine.lib');
      const { isMobileDevice } = await import('@/tools/media/run-media.lib');
      const file = files.file;
      if (!isRawName(file.name)) throw new Error('unsupported input — use a Camera RAW file (.dng, .arw, .cr2, .cr3, .nef, .orf, .raf, .rw2…)');
      const fmt = String(params.format ?? 'jpg').toLowerCase().replace('jpeg', 'jpg');
      if (fmt !== 'jpg' && fmt !== 'png') throw new Error(`unsupported format "${params.format}" — use jpg or png`);
      const tooBig = checkInputSize(file.size, isMobileDevice());
      if (tooBig) throw new Error(tooBig);
      const inName = safeName(file.name);
      const { args, outName } = dcrawArgs(inName, { wb: 'camera' });
      onProgress?.(0.1, 'starting Linux');
      const engine = await getEngine();
      onProgress?.(0.5, 'developing the RAW photo');
      const r = await runOrThrow(engine, 'dcraw_emu', args, { files: { [inName]: new Uint8Array(await file.arrayBuffer()) }, outputs: [outName] });
      const ppm = r.files[outName];
      if (!ppm || ppm.length === 0) throw new Error('LibRaw produced no output');
      const blob = await encodeImageData(decodePpm(ppm), fmt);
      return { blob, filename: rawOutName(file.name, fmt), text: `converted to ${fmt.toUpperCase()} — ${humanSize(blob.size)}` };
    },
  },
  {
    toolId: 'font-convert', description: 'Convert a font between TTF, OTF, WOFF and WOFF2 with fontTools, optionally keeping only some characters (subset)',
    match: re(/\b(font|typeface)\b.*\b(convert|woff2?|ttf|otf|subset)\b|\b(convert|subset)\b.*\b(font|typeface)\b|\.(ttf|otf|woff2?)\b|\b(ttf|otf|woff2?)\b/i),
    files: [{ key: 'file', accept: '.ttf,.otf,.woff,.woff2', label: 'Font' }],
    params: [
      { key: 'format', type: 'string', label: 'Format (woff2/woff/plain)', default: 'woff2' },
      { key: 'subset', type: 'string', label: 'Keep only these characters (optional)', default: '' },
    ],
    execute: async ({ files, params }, onProgress) => {
      const { fontArgs, fontOutName, detectOutline, isFontName, fmtBytes } = await import('@/tools/files/font.lib');
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const { checkInputSize, safeName } = await import('@/services/unkernel/engine.lib');
      const { isMobileDevice } = await import('@/tools/media/run-media.lib');
      const file = files.file;
      if (!isFontName(file.name)) throw new Error('unsupported input — use a .ttf, .otf, .woff or .woff2 font');
      const fmt = String(params.format ?? 'woff2').toLowerCase();
      if (fmt !== 'woff2' && fmt !== 'woff' && fmt !== 'plain') throw new Error(`unsupported format "${params.format}" — use woff2, woff or plain`);
      const subset = String(params.subset ?? '');
      const tooBig = checkInputSize(file.size, isMobileDevice());
      if (tooBig) throw new Error(tooBig);
      const inName = safeName(file.name);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const to = fmt === 'plain' ? (detectOutline(bytes) ?? 'ttf') : fmt;
      const { cmd, args, outName } = fontArgs(inName, to, subset || undefined);
      onProgress?.(0.1, 'starting Linux');
      const engine = await getEngine();
      onProgress?.(0.5, 'converting the font');
      const r = await runOrThrow(engine, cmd, args, { files: { [inName]: bytes }, outputs: [outName] });
      const out = r.files[outName];
      if (!out || out.length === 0) throw new Error('fontTools produced no output');
      return { blob: new Blob([out as BlobPart], { type: 'font/' + to }), filename: fontOutName(file.name, to, !!subset), text: `converted to ${to.toUpperCase()} — ${fmtBytes(file.size)} → ${fmtBytes(out.length)}` };
    },
  },
  {
    toolId: 'document-convert', description: 'Convert a document (Markdown, Word, ODT, EPUB, HTML, RST, LaTeX, text) to another format with Pandoc — docx, odt, epub, html, md, rst, latex or txt',
    match: re(/pandoc|(markdown|\bmd\b|docx|word|odt|epub|rst|latex).*\b(to|into|as)\b.*\b(docx|word|odt|epub|html|markdown|\bmd\b|rst|latex|plain text|txt)\b|(convert|change|turn|export).*\b(markdown|docx|odt|epub|rst|latex)\b.*\b(file|document|doc)\b/i),
    files: [{ key: 'file', accept: '.md,.markdown,.docx,.odt,.epub,.html,.htm,.rst,.tex,.txt', label: 'Document' }],
    params: [{ key: 'to', type: 'string', label: 'Format (docx/odt/epub/html/md/rst/latex/txt)', default: 'docx' }],
    execute: async ({ files, params }, onProgress) => {
      const { pandocArgs, PANDOC_TARGETS, isPandocInput } = await import('@/tools/documents/pandoc.lib');
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const { checkInputSize, safeName } = await import('@/services/unkernel/engine.lib');
      const { isMobileDevice } = await import('@/tools/media/run-media.lib');
      const file = files.file;
      if (!isPandocInput(file.name)) throw new Error('unsupported input — use .md, .docx, .odt, .epub, .html, .rst, .tex or .txt');
      const want = String(params.to ?? 'docx').toLowerCase().replace(/^\./, '');
      const alias: Record<string, string> = { markdown: 'md', tex: 'latex', text: 'txt', word: 'docx' };
      const to = PANDOC_TARGETS.find(t => t.value === (alias[want] ?? want));
      if (!to) throw new Error(`unsupported format "${want}" — use ${PANDOC_TARGETS.map(t => t.value).join(', ')}`);
      const tooBig = checkInputSize(file.size, isMobileDevice());
      if (tooBig) throw new Error(tooBig);
      const inName = safeName(file.name);
      const { args, outName } = pandocArgs(inName, to.value, {});
      onProgress?.(0.1, 'starting Linux');
      const engine = await getEngine();
      onProgress?.(0.5, 'converting with Pandoc');
      const r = await runOrThrow(engine, 'pandoc', args, { files: { [inName]: new Uint8Array(await file.arrayBuffer()) }, outputs: [outName] });
      const out = r.files[outName];
      if (!out || out.length === 0) throw new Error('Pandoc produced no output');
      return { blob: new Blob([out as BlobPart]), filename: outName, text: `converted to ${to.value} — ${humanSize(out.length)}` };
    },
  },
  {
    toolId: 'video-compress', description: 'Compress a video file to a target size in megabytes',
    match: re(/(video|vid|mp4|mov|mkv|movie|clip|footage|webm).*(compress|smaller|reduce|shrink|size|\bmb\b|\bkb\b)|(compress|smaller|reduce|shrink).*(video|vid|mp4|mov|mkv|movie|clip|footage|webm)/i),
    files: [{ key: 'file', accept: 'video/*', label: 'Video' }],
    params: [
      { key: 'targetMb', type: 'number', label: 'Target MB', default: 25 },
      { key: 'maxWidth', type: 'number', label: 'Max width px (0 = keep)', default: 0 },
      { key: 'keepAudio', type: 'string', label: 'Keep audio? yes/no', default: 'yes' },
    ],
    execute: async ({ files, params }, onProgress) => {
      const { getMediaDuration, compressVideo } = await import('@/tools/media/encode.lib');
      const { runWithFallback, mb, signal } = await mediaRunner();
      const durationSec = await getMediaDuration(files.file);
      if (!(durationSec > 0)) throw new Error("couldn't read the video's duration");
      const keepAudio = String(params.keepAudio ?? 'yes').toLowerCase() !== 'no';
      const opts = {
        targetBytes: (Number(params.targetMb) || 25) * 1024 * 1024,
        durationSec,
        maxWidth: Number(params.maxWidth) || 0,
        audioKbps: keepAudio ? 128 : 0,
      };
      const r = await runWithFallback(
        { kind: 'compress-video', inputExt: extOf(files.file), needVideo: 'avc', needAudio: keepAudio ? 'aac' : null },
        s => mb.mbCompressVideo(files.file, opts, p => onProgress?.(p), s).then(x => x.blob),
        () => compressVideo(files.file, opts, p => onProgress?.(p)),
        signal,
      );
      const blob = r.value;
      if (blob.size === 0) throw new Error('compression produced an empty file — try a larger target size');
      return { blob, filename: 'compressed.mp4', text: withMode(`compressed to ${humanSize(blob.size)}`, r.engine) };
    },
  },
  {
    toolId: 'video-convert', description: 'Convert a video to another format — mp4, webm or mov',
    match: re(/(convert|transcode|re-?encode|change).*(video|mp4|mov|webm|mkv|clip).*(to|into|as).*(mp4|webm|mov|mkv)|(video|mp4|mov|mkv|clip)\b.*\b(to|into)\b.*(mp4|webm|mov|mkv)|\b(to|into) ?(webm|mov|mkv)\b/i),
    files: [{ key: 'file', accept: 'video/*', label: 'Video' }],
    params: [{ key: 'format', type: 'string', label: 'Format (mp4/webm/mov)', default: 'mp4' }],
    execute: async ({ files, params }, onProgress) => {
      const { convertVideo, VIDEO_FORMATS } = await import('@/tools/media/encode.lib');
      const fmt = String(params.format ?? 'mp4').toLowerCase();
      const spec = VIDEO_FORMATS.find(f => f.id === fmt);
      if (!spec) throw new Error(`unsupported format "${fmt}" — use mp4, webm or mov`);
      const { runWithFallback, mb, signal } = await mediaRunner();
      const webm = spec.id === 'webm';
      const r = await runWithFallback(
        { kind: 'convert-video', inputExt: extOf(files.file), needVideo: webm ? 'vp9' : 'avc', needAudio: webm ? 'opus' : 'aac' },
        s => mb.mbConvertVideo(files.file, { format: spec.id, quality: 'medium', maxWidth: 0, muted: false, trimStart: 0, trimDuration: 0 }, p => onProgress?.(p), s),
        () => convertVideo(files.file, { format: spec.id }, p => onProgress?.(p)),
        signal,
      );
      const blob = r.value;
      return { blob, filename: `converted.${spec.id}`, text: withMode(`converted to ${spec.id.toUpperCase()} — ${Math.round(blob.size / 1024 / 1024 * 10) / 10} MB`, r.engine) };
    },
  },
  {
    toolId: 'video-to-gif', description: 'Turn a video into an animated GIF (optional fps and width)',
    match: re(/\bgif\b|to ?gif|make (a |an )?gif|video ?to ?gif/i),
    files: [{ key: 'file', accept: 'video/*', label: 'Video' }],
    params: [
      { key: 'fps', type: 'number', label: 'FPS', default: 12 },
      { key: 'width', type: 'number', label: 'Width px', default: 480 },
    ],
    execute: async ({ files, params }, onProgress) => {
      const { videoToGif } = await import('@/tools/media/encode.lib');
      const blob = await videoToGif(files.file, { fps: Number(params.fps) || 12, width: Number(params.width) || 480 }, p => onProgress?.(p));
      return { blob, filename: 'animation.gif', text: `made a GIF — ${Math.round(blob.size / 1024)} KB` };
    },
  },
  {
    // Backed by the real audio-convert tool: re-encoding an mp3 at a lower
    // bitrate is how you shrink it. Handles "compress this mp3 to 3 MB".
    toolId: 'audio-convert', description: 'Compress an audio file (e.g. shrink an MP3) to a target size in megabytes',
    match: re(/(audio|mp3|wav|m4a|aac|ogg|flac|song|track|sound|voice ?note).*(compress|smaller|reduce|shrink|size|\bmb\b|\bkb\b)|(compress|smaller|reduce|shrink).*(audio|mp3|wav|m4a|aac|ogg|flac|song|track|sound)/i),
    files: [{ key: 'file', accept: 'audio/*', label: 'Audio' }],
    params: [{ key: 'targetMb', type: 'number', label: 'Target MB', default: 5 }],
    execute: async ({ files, params }, onProgress) => {
      const { getMediaDuration, compressAudio, computeAudioKbps } = await import('@/tools/media/encode.lib');
      const { runWithFallback, mb, signal } = await mediaRunner();
      const durationSec = await getMediaDuration(files.file);
      if (!(durationSec > 0)) throw new Error("couldn't read the audio's duration");
      const targetBytes = (Number(params.targetMb) || 5) * 1024 * 1024;
      const r = await runWithFallback(
        { kind: 'convert-audio', inputExt: extOf(files.file), needAudio: 'mp3' },
        s => mb.mbConvertAudio(files.file, { format: 'mp3', kbps: computeAudioKbps(targetBytes, durationSec), trimStart: 0, trimDuration: 0 }, p => onProgress?.(p), s),
        () => compressAudio(files.file, { targetBytes, durationSec }, p => onProgress?.(p)),
        signal,
      );
      const blob = r.value;
      return { blob, filename: 'compressed.mp3', text: withMode(`compressed to ${Math.round(blob.size / 1024)} KB`, r.engine) };
    },
  },
  {
    toolId: 'video-to-audio', description: 'Extract the audio track from a video as an MP3 (e.g. mp4 to mp3)',
    match: re(/(extract|get|rip|grab|pull).*(audio|sound|mp3)|(video|mp4|mov|mkv|clip|movie).*(to|into|2).*(audio|mp3|sound)|\bmp4\b.*\bmp3\b|video ?to ?audio|audio ?from ?(the )?video/i),
    files: [{ key: 'file', accept: 'video/*', label: 'Video' }],
    params: [],
    execute: async ({ files }, onProgress) => {
      const { extractAudio } = await import('@/tools/media/encode.lib');
      const { runWithFallback, mb, signal } = await mediaRunner();
      // The request is phrased as "to MP3", so the assistant keeps MP3 output.
      const r = await runWithFallback(
        { kind: 'extract-audio', inputExt: extOf(files.file), needAudio: 'mp3' },
        s => mb.mbExtractAudio(files.file, { as: 'mp3' }, p => onProgress?.(p), s).then(x => x.blob),
        () => extractAudio(files.file, p => onProgress?.(p)),
        signal,
      );
      const blob = r.value;
      return { blob, filename: 'audio.mp3', text: withMode(`extracted ${Math.round(blob.size / 1024)} KB of audio`, r.engine) };
    },
  },
  {
    toolId: 'media-trim', description: 'Trim/cut an audio or video file to a time range (start and end, e.g. 0:10 to 0:30)',
    // Require a media noun near the verb so "crop/cut/trim IMAGE" doesn't grab the
    // audio/video trimmer (image cropping is a different, interactive tool).
    match: re(/\b(trim|cut|crop|shorten)\b.*(video|audio|clip|mp3|mp4|wav|m4a|song|track|movie|footage|recording|sound)|(video|audio|clip|mp3|mp4|wav|m4a|song|track|movie|footage|recording|sound).*\b(trim|cut|crop|shorten)\b|\b(trim|cut|shorten) (this|it|that)\b/i),
    files: [{ key: 'file', accept: 'audio/*,video/*', label: 'Audio or video' }],
    params: [
      { key: 'start', type: 'string', label: 'Start (e.g. 0:10)', default: '0' },
      { key: 'end', type: 'string', label: 'End (e.g. 0:30)' },
    ],
    execute: async ({ files, params }, onProgress) => {
      const { getMediaDuration, trimMedia } = await import('@/tools/media/encode.lib');
      const { parseTime } = await import('@/tools/media/trim.lib');
      const durationSec = await getMediaDuration(files.file);
      if (!(durationSec > 0)) throw new Error("couldn't read the media's duration");
      const startSec = parseTime(String(params.start ?? '0')) ?? 0;
      const endSec = parseTime(String(params.end ?? '')) ?? durationSec;
      const isVideo = files.file.type.startsWith('video');
      const ext = (files.file.name.match(/\.([^.]+)$/)?.[1] || (isVideo ? 'mp4' : 'mp3')).toLowerCase();
      const { runWithFallback, mb, signal } = await mediaRunner();
      const run = await runWithFallback(
        { kind: 'trim', inputExt: ext, needAudio: 'copy' },
        s => mb.mbTrim(files.file, { startSec, endSec }, p => onProgress?.(p), s),
        () => trimMedia(files.file, { startSec, endSec, durationSec, isVideo, ext }, p => onProgress?.(p)),
        signal,
      );
      const r = run.value;
      return { blob: r.blob, filename: `trimmed.${r.ext}`, text: withMode(`trimmed to ${Math.round((endSec - startSec) * 10) / 10}s`, run.engine) };
    },
  },
];

export function scopeExecutors(query: string): AgentExecutor[] {
  const q = expandIndonesian(query); // recognize Bahasa Indonesia keywords too
  return AGENT_EXECUTORS.filter(e => e.match(q));
}

export function executorFor(toolId: string): AgentExecutor | undefined {
  return AGENT_EXECUTORS.find(e => e.toolId === toolId);
}

/** Guard used by tests: every executor must reference a real tool (via `page`,
 *  else its `toolId`). Also flags duplicate function names. */
export function unknownExecutorIds(): string[] {
  return AGENT_EXECUTORS.filter(e => !getToolById(e.page ?? e.toolId)).map(e => e.toolId);
}

/** Function names must be unique (they're what the model calls). */
export function duplicateExecutorIds(): string[] {
  const seen = new Set<string>();
  const dupes: string[] = [];
  for (const e of AGENT_EXECUTORS) { if (seen.has(e.toolId)) dupes.push(e.toolId); seen.add(e.toolId); }
  return dupes;
}
