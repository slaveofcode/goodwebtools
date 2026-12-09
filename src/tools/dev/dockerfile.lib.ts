/** Dockerfile Build: input validation, driver argv, context files, result and failure parsing (pure, unit-tested). */
import { isAllowedHost } from '../../../worker/build-allowlist.js';

export const PLATFORMS = ['linux/amd64', 'linux/arm64', 'linux/386', 'linux/arm/v7'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const DEFAULT_TAG = 'gwt-build:latest';
export const MAX_DOCKERFILE_BYTES = 1024 * 1024;
export const MAX_CONTEXT_BYTES = 200 * 1024 * 1024;
/** Path of the driver inside the guest; argv starts with it (run as `sh <argv>`). */
export const DRIVER = '/usr/share/gwt/build.sh';

const TAG_RE = /^[a-z0-9]+([._-][a-z0-9]+)*(\/[a-z0-9]+([._-][a-z0-9]+)*)*(:[A-Za-z0-9_][A-Za-z0-9_.-]{0,127})?$/;
const ARG_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const TARGET_RE = /^[A-Za-z0-9_.-]{1,64}$/;

export type BuildField = 'dockerfile' | 'tag' | 'buildArgs' | 'target' | 'platform';
export interface BuildInput { dockerfile: string; tag: string; buildArgs: string; target: string; platform: string }
export interface ValidBuild { ok: true; tag: string; buildArgs: [string, string][]; target: string | null }
export type CheckedBuild = ValidBuild | { ok: false; field: BuildField };

export function validateBuild(i: BuildInput): CheckedBuild {
  if (!(PLATFORMS as readonly string[]).includes(i.platform)) return { ok: false, field: 'platform' };
  if (i.dockerfile.trim() === '' || new TextEncoder().encode(i.dockerfile).length > MAX_DOCKERFILE_BYTES) {
    return { ok: false, field: 'dockerfile' };
  }
  const tag = i.tag.trim() || DEFAULT_TAG;
  if (!TAG_RE.test(tag)) return { ok: false, field: 'tag' };
  const target = i.target.trim();
  if (target !== '' && !TARGET_RE.test(target)) return { ok: false, field: 'target' };
  const buildArgs: [string, string][] = [];
  for (const raw of i.buildArgs.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (line.trim() === '') continue;
    const eq = line.indexOf('=');
    const key = eq < 0 ? line : line.slice(0, eq);
    if (eq < 0 || !ARG_KEY_RE.test(key)) return { ok: false, field: 'buildArgs' };
    buildArgs.push([key, line.slice(eq + 1)]);
  }
  return { ok: true, tag, buildArgs, target: target === '' ? null : target };
}

/**
 * Arguments for `sh`, i.e. starting with the driver path. `contextArchive` is the guest file name
 * (`ctx.zip`, `ctx.tar`, `ctx.tar.gz`) when the user dropped one archive; otherwise the context is
 * the directory `ctx`. The Dockerfile is `Dockerfile` and the output directory `out`.
 * Every user value is its own argument (build args as one `K=V` after `--build-arg`).
 */
export function buildArgv(v: ValidBuild, platform: Platform, contextArchive?: string): string[] {
  return [
    DRIVER, platform, v.tag, 'Dockerfile', contextArchive ?? 'ctx', 'out',
    ...(v.target ? ['--target', v.target] : []),
    ...v.buildArgs.flatMap(([k, val]) => ['--build-arg', `${k}=${val}`]),
  ];
}

export type ContextResult = { ok: true; files: Record<string, Uint8Array> } | { ok: false; reason: 'traversal' | 'too-big' };

/** Maps user files to `ctx/<path>`. Refuses absolute paths, `..` segments, backslashes, NUL; total at most 200 MB. */
export function contextFiles(files: { path: string; bytes: Uint8Array }[]): ContextResult {
  const out: Record<string, Uint8Array> = {};
  let total = 0;
  for (const f of files) {
    const p = f.path;
    if (p === '' || p.startsWith('/') || p.includes('\\') || p.includes('\0')) return { ok: false, reason: 'traversal' };
    const parts = p.split('/');
    if (parts.includes('..')) return { ok: false, reason: 'traversal' };
    const clean = parts.filter(s => s !== '' && s !== '.');
    if (clean.length === 0) return { ok: false, reason: 'traversal' };
    total += f.bytes.length;
    if (total > MAX_CONTEXT_BYTES) return { ok: false, reason: 'too-big' };
    out[`ctx/${clean.join('/')}`] = f.bytes;
  }
  // No context (or an empty folder): build.sh needs the ctx directory to exist, and
  // the guest only creates directories for the files it is given. An empty
  // .dockerignore is a no-op context file.
  if (files.length === 0) out['ctx/.dockerignore'] = new Uint8Array(0);
  return { ok: true, files: out };
}

export interface BuildResult { size: number; digest: string; arch: string; tag: string }

/** Last `GWT-RESULT {json}` line of stdout; the `os` field is not kept (always linux). */
export function parseResult(stdout: string): BuildResult | null {
  const lines = stdout.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].replace(/\r$/, '');
    if (!line.startsWith('GWT-RESULT ')) continue;
    try {
      const j = JSON.parse(line.slice('GWT-RESULT '.length)) as Record<string, unknown>;
      if (typeof j.size === 'number' && typeof j.digest === 'string' && typeof j.arch === 'string' && typeof j.tag === 'string') {
        return { size: j.size, digest: j.digest, arch: j.arch, tag: j.tag };
      }
    } catch { /* fall through: not valid JSON */ }
    return null;
  }
  return null;
}

export type Failure =
  | { kind: 'blocked-host'; host: string }
  | { kind: 'auth' } | { kind: 'rate' } | { kind: 'oom' }
  | { kind: 'disk' }
  | { kind: 'network' }
  | { kind: 'engine' } | { kind: 'context' }
  | { kind: 'other' };

const RESET_RE = /Connection reset by peer|ECONNRESET|network connection aborted|Recv failure/;
const AUTH_RE = /unauthorized|authentication required|requested access to the resource is denied|invalid status code from registry 401|\b401 Unauthorized|:\s*401\b/i;
const RATE_RE = /toomanyrequests|429 Too Many Requests|invalid status code from registry 429|too many requests|:\s*429\b/i;
const OOM_RE = /\bKilled\b|out of memory|\bOOM\b/i;
const DISK_RE = /ENOSPC|no space left on device/i;
/** A 502/503/504 from the relay's registry or npm routes: the relay is paused (`BUILD_RELAY=off`) or cannot reach upstream. */
const GATEWAY_RE = /unexpected HTTP status: 50[234]\b|StatusCode: 50[234]\b|invalid status code from registry 50[234]\b|\b50[234] (Bad Gateway|Service Unavailable|Gateway Timeout)\b/i;

const hostOf = (u: string): string => u.replace(/^https?:\/\//, '').replace(/[:/].*$/, '').toLowerCase();
const blocked = (h: string): boolean => !isAllowedHost(h) && !h.endsWith('.gwt');

/** Host named by a reset log, or null: busybox wget, git, npm, apk, then URLs in the failing RUN line. */
function resetHost(log: string): string | null {
  const m = /Connecting to (\S+) \(198\.18\./.exec(log)
    ?? /unable to access '(https?:\/\/[^/']+)/.exec(log)
    ?? /request to (https?:\/\/[^/\s]+)/.exec(log)
    ?? /fetching (https?:\/\/[^/\s]+)/.exec(log);
  if (m) return hostOf(m[1]);
  const step = /Error: building at STEP "RUN ([^\n]*)"/.exec(log);
  if (!step) return null;
  const hosts = [...step[1].matchAll(/https?:\/\/[^/\s"'\\]+/g)].map(x => hostOf(x[0]));
  return hosts.find(blocked) ?? hosts[0] ?? null;
}

/**
 * Classify a failed build from its log and exit code. The driver's own codes win (4 engine, 6 context).
 * A reset against a non-allowlisted host is `blocked-host`; this includes registry.npmjs.org, which RUN steps
 * must reach through the `.pkg.gwt` route, so a reset there means the route was bypassed.
 * A 502/503/504 from the relay's routes (paused relay, upstream down) is `network`.
 * `disk` (no space left) is separate from `oom` so the page can suggest a smaller context rather than less memory.
 */
export function classifyFailure(log: string, exitCode: number): Failure {
  if (exitCode === 4) return { kind: 'engine' };
  if (exitCode === 6) return { kind: 'context' };
  if (RESET_RE.test(log)) {
    const host = resetHost(log);
    return host && blocked(host) ? { kind: 'blocked-host', host } : { kind: 'network' };
  }
  if (AUTH_RE.test(log)) return { kind: 'auth' };
  if (RATE_RE.test(log)) return { kind: 'rate' };
  if (GATEWAY_RE.test(log)) return { kind: 'network' };
  if (DISK_RE.test(log)) return { kind: 'disk' };
  if (OOM_RE.test(log)) return { kind: 'oom' };
  return { kind: 'other' };
}

const RELAY_RE = /\b503\b|WebSocket|wisp|socket|network|connect|ECONN|fetch failed|Failed to fetch|paused/i;

/** Failure kind for an exception thrown (not a non-zero exit): relay or socket wording is `network`, else `engine` before boot and `other` after. */
export function thrownKind(message: string, engineUp: boolean): Failure['kind'] {
  if (RELAY_RE.test(message)) return 'network';
  return engineUp ? 'other' : 'engine';
}
