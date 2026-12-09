/**
 * Pure helpers for running a built image in Dockerfile Build: the argv for the
 * guest's run driver (scripts/unkernel/docker/run.sh, in gwt-docker-2) and the
 * parsers for what it prints. No DOM, no engine: the islands do the I/O.
 */

export const RUN_DRIVER = '/usr/share/gwt/run.sh';
export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;
export type Method = (typeof METHODS)[number];

/** A request body the page sends (10 MiB). */
export const MAX_REQUEST_BODY = 10 * 1024 * 1024;
/** A response body the driver keeps (5 MiB; run.sh cuts it there). */
export const MAX_RESPONSE_BODY = 5 * 1024 * 1024;
/** A file Files can download (100 MiB; run.sh refuses bigger). */
export const MAX_FILE_DOWNLOAD = 100 * 1024 * 1024;
/** How much of a file or response body is shown as text (256 KiB). */
export const MAX_PREVIEW = 256 * 1024;
/** Characters a Run-tab command may print before it is stopped (the page keeps only the last lines). */
export const RUN_MAX_OUTPUT = 4 * 1024 * 1024;
export const REQUEST_TIMEOUT_S = 30;
export const MAX_TIMEOUT_S = 120;

/** Typed into a pty: the shell becomes the container's shell or server. */
export const SHELL_LINE = `exec sh ${RUN_DRIVER} shell\n`;
export const SERVE_LINE = `exec sh ${RUN_DRIVER} serve\n`;

/**
 * Splits a command line the way a shell would for plain words: whitespace
 * separates; '…' is literal; "…" honours \" and \\; a bare \x is x.
 * Null on an unbalanced quote (or a trailing backslash); [] for blank.
 */
export function splitCommand(line: string): string[] | null {
  const words: string[] = [];
  let word = '';
  let inWord = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "'") {
      const end = line.indexOf("'", i + 1);
      if (end < 0) return null;
      word += line.slice(i + 1, end);
      inWord = true;
      i = end;
    } else if (c === '"') {
      let j = i + 1;
      for (; j < line.length && line[j] !== '"'; j++) {
        if (line[j] === '\\' && (line[j + 1] === '"' || line[j + 1] === '\\')) j++;
        word += line[j];
      }
      if (j >= line.length) return null;
      inWord = true;
      i = j;
    } else if (c === '\\') {
      if (i + 1 >= line.length) return null;
      word += line[++i];
      inWord = true;
    } else if (/\s/.test(c)) {
      if (inWord) words.push(word);
      word = '';
      inWord = false;
    } else {
      word += c;
      inWord = true;
    }
  }
  if (inWord) words.push(word);
  return words;
}

export function loadArgv(archive: string, tag: string): string[] {
  return [RUN_DRIVER, 'load', archive, tag];
}

/** With no cmd, the image's ENTRYPOINT plus CMD. */
export function execArgv(o: { cmd?: string[]; workdir?: string; env?: [string, string][] }): string[] {
  const argv = [RUN_DRIVER, 'exec'];
  if (o.workdir) argv.push('--workdir', o.workdir);
  for (const [k, v] of o.env ?? []) argv.push('--env', `${k}=${v}`);
  return [...argv, '--', ...(o.cmd ?? [])];
}

export function requestArgv(o: {
  method: Method; port: number; path: string; outDir: string;
  headers: [string, string][]; dataFile?: string; timeoutS: number;
}): string[] {
  const argv = [RUN_DRIVER, 'request', o.method, `http://localhost:${o.port}${o.path}`, o.outDir];
  for (const [k, v] of o.headers) argv.push('--header', `${k}: ${v}`);
  if (o.dataFile) argv.push('--data-file', o.dataFile);
  return [...argv, '--timeout', String(o.timeoutS)];
}

export const lsArgv = (path: string): string[] => [RUN_DRIVER, 'ls', path];
export const getArgv = (path: string, out: string): string[] => [RUN_DRIVER, 'get', path, out];
export const inspectArgv = (): string[] => [RUN_DRIVER, 'inspect'];
export const stopArgv = (): string[] => [RUN_DRIVER, 'stop'];

/** An integer 1-65535, else null. */
export function validatePort(s: string): number | null {
  const t = s.trim();
  if (!/^\d{1,5}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= 65535 ? n : null;
}

/** A request path or container path: starts with /, no whitespace or control characters, at most 2048 characters. */
export function validatePath(p: string): boolean {
  // eslint-disable-next-line no-control-regex
  return p.length <= 2048 && p.startsWith('/') && !/[\s\u0000-\u001f\u007f]/.test(p);
}

/** The JSON after the last `PREFIX ` line, or null. */
function lastJson(stdout: string, prefix: string): unknown {
  const line = stdout.split('\n').reverse().find(l => l.startsWith(`${prefix} `));
  if (!line) return null;
  try {
    return JSON.parse(line.slice(prefix.length + 1));
  } catch {
    return null;
  }
}

export function parseLoad(stdout: string): { arch: string; os: string } | null {
  const r = lastJson(stdout, 'GWT-RUN') as { arch?: unknown; os?: unknown } | null;
  return r && typeof r.arch === 'string' && typeof r.os === 'string' ? { arch: r.arch, os: r.os } : null;
}

export interface HttpResponse {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: Uint8Array;
  timeMs: number;
  truncated: boolean;
}
export type RequestError = { error: 'refused' | 'timeout' | 'other'; curl: number };

/** run.sh request's outcome: its GWT-RESPONSE line plus OUTDIR/headers and OUTDIR/body. */
export function parseResponse(stdout: string, headers: Uint8Array, body: Uint8Array): HttpResponse | RequestError {
  const r = lastJson(stdout, 'GWT-RESPONSE') as { status?: unknown; time?: unknown; truncated?: unknown; curl?: unknown } | null;
  if (!r || typeof r.status !== 'number' || typeof r.curl !== 'number') return { error: 'other', curl: -1 };
  if (r.status === 0) return { error: r.curl === 7 ? 'refused' : r.curl === 28 ? 'timeout' : 'other', curl: r.curl };
  // The last block: curl -D writes every response (100 Continue, redirects) in turn.
  const blocks = new TextDecoder().decode(headers).replace(/\r\n/g, '\n').split(/\n\n/).filter(b => b.trim());
  const lines = (blocks.at(-1) ?? '').split('\n');
  const statusLine = /^HTTP\/\S+\s+(\d{3})\s*(.*)$/.exec(lines[0] ?? '');
  const parsed: [string, string][] = [];
  for (const l of lines.slice(1)) {
    const i = l.indexOf(':');
    if (i > 0) parsed.push([l.slice(0, i).trim(), l.slice(i + 1).trim()]);
  }
  return {
    status: r.status,
    statusText: statusLine?.[2].trim() ?? '',
    headers: parsed,
    body,
    timeMs: Math.round((typeof r.time === 'number' ? r.time : 0) * 1000),
    truncated: r.truncated === true,
  };
}

export interface ImageConfig {
  entrypoint: string[] | null;
  cmd: string[] | null;
  env: string[];
  workingDir: string;
  exposedPorts: number[];
  user: string;
  labels: Record<string, string>;
  layers: number;
  size: number;
}

const strings = (v: unknown): string[] | null => (Array.isArray(v) && v.every(s => typeof s === 'string') ? v : null);

/** run.sh inspect: buildah's image JSON on one GWT-INSPECT line. */
export function parseInspect(stdout: string): ImageConfig | null {
  const j = lastJson(stdout, 'GWT-INSPECT') as {
    Manifest?: unknown;
    OCIv1?: { config?: Record<string, unknown>; rootfs?: { diff_ids?: unknown } };
  } | null;
  if (!j || typeof j !== 'object' || !j.OCIv1) return null;
  const c = j.OCIv1.config ?? {};
  const ports = Object.keys((c.ExposedPorts as Record<string, unknown> | undefined) ?? {})
    .map(p => /^(\d+)\/tcp$/.exec(p))
    .filter((m): m is RegExpExecArray => !!m)
    .map(m => Number(m[1]));
  const labels: Record<string, string> = {};
  for (const [k, v] of Object.entries((c.Labels as Record<string, unknown> | undefined) ?? {})) if (typeof v === 'string') labels[k] = v;
  let size = 0;
  try {
    const m = JSON.parse(typeof j.Manifest === 'string' ? j.Manifest : '{}') as { layers?: { size?: unknown }[] };
    for (const l of m.layers ?? []) if (typeof l.size === 'number') size += l.size;
  } catch { /* no manifest: size 0 */ }
  const diffIds = j.OCIv1.rootfs?.diff_ids;
  return {
    entrypoint: strings(c.Entrypoint),
    cmd: strings(c.Cmd),
    env: strings(c.Env) ?? [],
    workingDir: typeof c.WorkingDir === 'string' ? c.WorkingDir : '',
    exposedPorts: ports,
    user: typeof c.User === 'string' ? c.User : '',
    labels,
    layers: Array.isArray(diffIds) ? diffIds.length : 0,
    size,
  };
}

/** The port a request goes to first: the image's first exposed TCP port, else 80. */
export function defaultPort(cfg: ImageConfig | null): number {
  return cfg?.exposedPorts[0] ?? 80;
}

export interface Entry {
  name: string;
  type: 'file' | 'dir' | 'link' | 'other';
  size: number;
  mode: string;
  target?: string;
}
const TYPES = new Set(['file', 'dir', 'link', 'other']);

/** run.sh ls: one GWT-LS line per entry; directories first, then by name. */
export function parseLs(stdout: string): Entry[] {
  const out: Entry[] = [];
  for (const line of stdout.split('\n')) {
    if (!line.startsWith('GWT-LS ')) continue;
    try {
      const e = JSON.parse(line.slice(7)) as Record<string, unknown>;
      if (typeof e.name !== 'string' || !TYPES.has(e.type as string)) continue;
      const entry: Entry = {
        name: e.name,
        type: e.type as Entry['type'],
        size: typeof e.size === 'number' ? e.size : 0,
        mode: typeof e.mode === 'string' ? e.mode : '',
      };
      if (typeof e.target === 'string') entry.target = e.target;
      out.push(entry);
    } catch { /* a cut line */ }
  }
  return out.sort((a, b) => (a.type === 'dir') !== (b.type === 'dir') ? (a.type === 'dir' ? -1 : 1) : a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}

/** Test mode: exit 0, and the expected text was in the output (outputMatcher; always true when none is given). */
export function testVerdict(exitCode: number, matched: boolean): 'pass' | 'fail' {
  return exitCode === 0 && matched ? 'pass' : 'fail';
}

export type RunErrorKind = 'no-container' | 'no-shell' | 'no-default-command' | 'path-refused' | 'url-refused' | 'engine';

/**
 * What a run.sh failure means, from its "GWT-ERROR <code> <reason>" line
 * (with the same exit code). Null when the code is the program's own: exec,
 * shell and serve pass it through.
 */
export function runErrorKind(stderr: string, exitCode: number): RunErrorKind | null {
  const m = /^GWT-ERROR (\d+) (.*)$/m.exec(stderr);
  if (!m || Number(m[1]) !== exitCode) return null;
  switch (exitCode) {
    case 2: return /no shell/.test(m[2]) ? 'no-shell' : /no default command/.test(m[2]) ? 'no-default-command' : null;
    case 4: return 'engine';
    case 5: return 'no-container';
    case 6: return 'path-refused';
    case 7: return 'url-refused';
    default: return null;
  }
}

/**
 * The exit code on a run.sh "GWT-ERROR <code> …" line in pty output (the terminal and
 * server sessions), for runErrorKind. Null when the driver printed no such line.
 */
export function ptyExitCode(output: string): number | null {
  const m = /^GWT-ERROR (\d+) /m.exec(output.replace(/\r/g, ''));
  return m ? Number(m[1]) : null;
}

/**
 * Whether streamed output contains `expect`, keeping only a tail as long as `expect`
 * instead of the whole output. Always found when nothing is expected.
 */
export function outputMatcher(expect?: string): { feed(chunk: string): void; found(): boolean } {
  let hit = !expect;
  let tail = '';
  return {
    feed(chunk) {
      if (hit || !expect) return;
      const s = tail + chunk;
      if (s.includes(expect)) { hit = true; return; }
      tail = expect.length > 1 ? s.slice(-(expect.length - 1)) : '';
    },
    found: () => hit,
  };
}
