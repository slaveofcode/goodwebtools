/**
 * Safe, lossless repairs for JSON that is almost valid — the kind people paste
 * from logs, terminals, config files and chat:
 *  - raw line breaks, tabs and other control characters inside strings
 *    (JSON needs them escaped: "Bad control character in string literal");
 *  - // and /* *\/ comments;
 *  - trailing commas before } or ];
 *  - a byte-order mark.
 * Nothing outside these is guessed at, so a repaired document means exactly
 * what the pasted text plainly meant.
 */

export type JsonFix = 'bom' | 'line-breaks' | 'control-chars' | 'comments' | 'trailing-commas';

export interface RepairOptions {
  /**
   * What a line break inside a string becomes: `escape` keeps it as \n (the
   * text really had several lines); `remove` joins the pieces (a terminal or
   * log viewer wrapped a long line).
   */
  lineBreaks?: 'escape' | 'remove';
}

export interface RepairResult {
  text: string;
  /** What was changed, in a fixed order; empty when the text was left alone. */
  fixes: JsonFix[];
  /** Line breaks found inside strings (a CRLF counts once). */
  lineBreaks: number;
}

const ORDER: JsonFix[] = ['bom', 'line-breaks', 'control-chars', 'comments', 'trailing-commas'];
const WS = ' \t\n\r';

const CONTROL_ESCAPES: Record<string, string> = { '\t': '\\t', '\b': '\\b', '\f': '\\f' };

/** Index just past whitespace and comments starting at i. */
function skipBlank(text: string, i: number): number {
  for (;;) {
    while (i < text.length && WS.includes(text[i])) i++;
    if (text.startsWith('//', i)) {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (text.startsWith('/*', i)) {
      const end = text.indexOf('*/', i + 2);
      i = end < 0 ? text.length : end + 2;
    } else {
      return i;
    }
  }
}

export function repairJson(input: string, opts: RepairOptions = {}): RepairResult {
  const remove = opts.lineBreaks === 'remove';
  const fixes = new Set<JsonFix>();
  let lineBreaks = 0;
  let text = input;
  if (text.charCodeAt(0) === 0xfeff) { text = text.slice(1); fixes.add('bom'); }

  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      out += ch;
      i++;
      while (i < text.length && text[i] !== '"') {
        const c = text[i];
        if (c === '\\' && i + 1 < text.length && text.charCodeAt(i + 1) >= 0x20) {
          out += c + text[i + 1];
          i += 2;
          continue;
        }
        if (c === '\\') { i++; continue; } // a backslash before a raw control character: let the character speak
        if (c === '\r' || c === '\n') {
          lineBreaks++;
          fixes.add('line-breaks');
          if (c === '\r' && text[i + 1] === '\n') i++;
          if (!remove) out += '\\n';
          i++;
          continue;
        }
        const code = text.charCodeAt(i);
        if (code < 0x20) {
          fixes.add('control-chars');
          out += CONTROL_ESCAPES[c] ?? `\\u${code.toString(16).padStart(4, '0')}`;
          i++;
          continue;
        }
        out += c;
        i++;
      }
      if (i < text.length) { out += '"'; i++; }
      continue;
    }
    if (text.startsWith('//', i) || text.startsWith('/*', i)) {
      fixes.add('comments');
      const next = skipBlank(text, i);
      // Keep a line break so the line numbers of later errors stay true.
      out += text.slice(i, next).includes('\n') ? '\n' : ' ';
      i = next;
      continue;
    }
    if (ch === ',') {
      const next = skipBlank(text, i + 1);
      if (text[next] === '}' || text[next] === ']') {
        fixes.add('trailing-commas');
        i++;
        continue;
      }
    }
    out += ch;
    i++;
  }
  return { text: out, fixes: ORDER.filter(f => fixes.has(f)), lineBreaks };
}

export interface LenientParse<T = unknown> {
  value: T;
  fixes: JsonFix[];
  lineBreaks: number;
}

/**
 * JSON.parse, falling back to {@link repairJson} when the text is almost JSON.
 * Throws the original JSON.parse error when the repair doesn't make it valid.
 */
export function parseJsonLenient<T = unknown>(text: string, opts: RepairOptions = {}): LenientParse<T> {
  try {
    return { value: JSON.parse(text) as T, fixes: [], lineBreaks: 0 };
  } catch (original) {
    const repaired = repairJson(text, opts);
    if (repaired.fixes.length === 0) throw original;
    try {
      return { value: JSON.parse(repaired.text) as T, fixes: repaired.fixes, lineBreaks: repaired.lineBreaks };
    } catch {
      throw original;
    }
  }
}
