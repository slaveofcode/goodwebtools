/** Pure helpers for the unkernel engine (no browser APIs, unit-tested). */
import { NPM_ROUTE_HOST, REGISTRIES } from '../../../worker/build-allowlist.js';
import { UNKERNEL_DOCKER_IMAGE, UNKERNEL_IMAGE } from './image';

/** Last `max` characters of stderr, prefixed with an ellipsis when truncated. */
export function stderrTail(s: string, max = 600): string {
  if (s.length <= max) return s;
  return '…' + s.slice(s.length - (max - 1));
}

const LIMIT_MB = { mobile: 150, desktop: 500 } as const;

/** Error message (in `lang`) when `bytes` exceeds the device limit, else null. */
export function checkInputSize(bytes: number, mobile: boolean, lang: 'en' | 'id' = 'en'): string | null {
  const n = mobile ? LIMIT_MB.mobile : LIMIT_MB.desktop;
  if (bytes <= n * 1e6) return null;
  return lang === 'id'
    ? `File terlalu besar untuk mesin Linux beta di perangkat ini (batas ${n} MB).`
    : `File is too large for the beta Linux engine on this device (limit ${n} MB).`;
}

/** Basename with every char outside [\w.-] replaced by `_` and leading `-` removed (never an option); the extension is kept. */
export function safeName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/[^\w.-]/g, '_').replace(/^-+/, '').replace(/^\.+$/, '');
  return cleaned || 'file';
}

/** safeName for each entry, made unique within the call via `-2`, `-3` before the extension. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const s = safeName(n);
    const count = (seen.get(s) ?? 0) + 1;
    seen.set(s, count);
    if (count === 1) return s;
    const dot = s.lastIndexOf('.');
    return dot > 0 ? `${s.slice(0, dot)}-${count}${s.slice(dot)}` : `${s}-${count}`;
  });
}

interface WalkFs {
  list(path: string): string[];
  stat(path: string): { type: string } | undefined;
}

/** Paths (relative, no leading slash) of the regular files under `dir`, sorted. Links are skipped. */
export function walkFiles(fs: WalkFs, dir = ''): string[] {
  const out: string[] = [];
  for (const name of fs.list('/' + dir)) {
    const rel = dir ? `${dir}/${name}` : name;
    const type = fs.stat('/' + rel)?.type;
    if (type === 'dir') out.push(...walkFiles(fs, rel));
    else if (type === 'file') out.push(rel);
  }
  return out.sort();
}

/**
 * Tools whose pages use the Linux engine: every `needsIsolation` tool plus the hybrid
 * tools (engine.lib.test.ts checks this against the registry). Leaving one of these
 * pages for a page not in this list stops the engines (engine.ts).
 */
export const ENGINE_TOOL_IDS: readonly string[] = [
  'linux-terminal', 'gpg-tool', 'openssl-tool', 'ssh-keygen', 'dockerfile-build',
  'esp-flasher', 'arduino-uploader', 'adb-fastboot',
  'document-convert', 'pdf-to-pdfa', 'raw-to-image', 'font-convert',
  // Hybrid: the built-in engine by default, Linux for some options.
  'pdf-compress', 'image-convert', 'zip', 'archive-extract', 'code-scratchpad',
];

/** Whether `pathname` (EN or /id/) is the page of a tool in ENGINE_TOOL_IDS. */
export function isEngineToolPath(pathname: string): boolean {
  const m = /^(?:\/id)?\/tools\/([^/]+)\/?$/.exec(pathname);
  return !!m && ENGINE_TOOL_IDS.includes(m[1]);
}

/**
 * Whether the pooled engine under `key` (`docker:…` for the docker profile, else the
 * default profile) should survive a client-side navigation to `toPathname`. Only a page
 * that uses that profile keeps it: the Dockerfile Build page keeps `docker:` engines and
 * every other engine tool keeps default ones, so a 2 GiB docker VM never outlives its page
 * and an idle gwt-1 VM is not carried onto the docker page.
 */
export function keepEngineOnSwap(key: string, toPathname: string | undefined): boolean {
  if (!toPathname || !isEngineToolPath(toPathname)) return false;
  const dockerPage = /^(?:\/id)?\/tools\/dockerfile-build\/?$/.test(toPathname);
  return key.startsWith('docker:') ? dockerPage : !dockerPage;
}

export type SupportResult = { ok: true } | { ok: false; reason: string };

/**
 * A cheap, synchronous mirror of the SDK's `checkSupport()` (WebAssembly, BigInt and
 * JSPI's `WebAssembly.Suspending`/`promising`), for UI decisions without loading the
 * SDK. It does not run the SDK's JSPI test module, so `checkSupport()` (engine.ts
 * `unkernelSupport`) still runs before a real boot.
 */
export function quickSupport(g: { WebAssembly?: unknown; BigInt?: unknown } = globalThis): SupportResult {
  const problems: string[] = [];
  const wa = g.WebAssembly as { instantiate?: unknown; Suspending?: unknown; promising?: unknown } | undefined;
  const wasm = typeof wa === 'object' && wa !== null && typeof wa.instantiate === 'function';
  if (!wasm) problems.push('WebAssembly is unavailable');
  if (typeof g.BigInt !== 'function') problems.push('BigInt is required for 64-bit WebAssembly values');
  if (wasm) {
    const missing: string[] = [];
    if (typeof wa.Suspending !== 'function') missing.push('WebAssembly.Suspending');
    if (typeof wa.promising !== 'function') missing.push('WebAssembly.promising');
    if (missing.length) problems.push(`${missing.join(' and ')} not defined (no JSPI)`);
  }
  return problems.length ? { ok: false, reason: problems.join('; ') } : { ok: true };
}

/**
 * A signal that aborts when either does, and a release that drops the listeners it added.
 * `a` is long-lived (the page's run signal), so without AbortSignal.any each run would
 * otherwise leave a listener on it until the page is left.
 */
export function anySignal(a: AbortSignal, b?: AbortSignal): [AbortSignal, () => void] {
  if (!b) return [a, () => {}];
  if (typeof AbortSignal.any === 'function') return [AbortSignal.any([a, b]), () => {}];
  const ac = new AbortController();
  const fire = () => ac.abort();
  const release = () => { a.removeEventListener('abort', fire); b.removeEventListener('abort', fire); };
  if (a.aborted || b.aborted) fire();
  else {
    a.addEventListener('abort', fire, { once: true });
    b.addEventListener('abort', fire, { once: true });
  }
  return [ac.signal, release];
}

export type EngineProfile = 'default' | 'docker';

/**
 * The guest network of the `docker` profile: a Wisp relay at `<origin>/api/wisp`, and
 * the registry and npm route hosts answered by the same-origin proxies (/oci/<registry>,
 * /pkg/npm). Plain HTTP from a RUN step goes through the relay's allowlist.
 */
export function dockerNetSpec(origin: string): { kind: 'net'; backend: { kind: 'wisp'; servers: string; routes: Record<string, string> } } {
  const routes: Record<string, string> = {};
  for (const [name, r] of Object.entries(REGISTRIES)) routes[(r as { route: string }).route] = `${origin}/oci/${name}`;
  routes[NPM_ROUTE_HOST] = `${origin}/pkg/npm`;
  const servers = `${origin.replace(/^http/, 'ws')}/api/wisp`;
  return { kind: 'net', backend: { kind: 'wisp', servers, routes } };
}

/**
 * The kernel options that differ by profile. The default profile has no network and the
 * gwt-1 image (and sets nothing else); `docker` boots gwt-docker-2 with the build relay
 * network, 2 GiB of memory (1.5 GiB on touch devices) and an in-memory scratch disk
 * (no `size`: the bundled template is large enough, measured in Task 4).
 */
export function profileKernelOptions(profile: EngineProfile, env: { origin: string; coarsePointer: boolean }) {
  if (profile !== 'docker') return { distro: UNKERNEL_IMAGE };
  return {
    distro: UNKERNEL_DOCKER_IMAGE,
    memoryMiB: env.coarsePointer ? 1536 : 2048,
    net: dockerNetSpec(env.origin),
    disks: [{ kind: 'data' as const, template: 'bundled' as const, mode: 'snapshot' as const, snapshotLimit: -1, name: 'gwt-docker-scratch' }],
  };
}

/** Options for a pty session: in /mnt/io, as root on the docker profile (buildah needs it). */
export function shellSpawnOptions(profile: EngineProfile, size?: { cols: number; rows: number }): { cwd: string; user?: string; cols?: number; rows?: number } {
  return { cwd: '/mnt/io', ...(profile === 'docker' ? { user: 'root' } : {}), ...size };
}
