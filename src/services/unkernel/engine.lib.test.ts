import { describe, it, expect, vi } from 'vitest';
import { stderrTail, checkInputSize, safeName, uniqueNames, walkFiles, ENGINE_TOOL_IDS, isEngineToolPath, keepEngineOnSwap, quickSupport, anySignal, dockerNetSpec, profileKernelOptions, shellSpawnOptions, terminalNetSpec, engineKey, parseEngineKey } from './engine.lib';
import { UNKERNEL_IMAGE, UNKERNEL_DOCKER_IMAGE } from './image';
import { tools } from '@/registry/tools';

describe('stderrTail', () => {
  it('keeps short input unchanged', () => {
    expect(stderrTail('boom')).toBe('boom');
  });
  it('truncates to max with a leading ellipsis', () => {
    const t = stderrTail('x'.repeat(700));
    expect(t.length).toBe(600);
    expect(t.startsWith('…')).toBe(true);
  });
});

describe('checkInputSize', () => {
  it('limits mobile to 150 MB', () => {
    expect(checkInputSize(151e6, true)).toContain('150 MB');
    expect(checkInputSize(149e6, true)).toBeNull();
  });
  it('limits desktop to 500 MB', () => {
    expect(checkInputSize(151e6, false)).toBeNull();
    expect(checkInputSize(501e6, false)).toContain('500 MB');
  });
});

describe('safeName', () => {
  it('takes the basename and replaces unsafe characters', () => {
    expect(safeName('../a b?.pdf')).toBe('a_b_.pdf');
    expect(safeName('C:\\x\\y z.txt')).toBe('y_z.txt');
  });
  it('strips leading dashes so a name is never parsed as an option', () => {
    expect(safeName('-x.pdf')).toBe('x.pdf');
    expect(safeName('--help')).toBe('help');
    expect(safeName('-')).toBe('file');
    expect(safeName('a-b.pdf')).toBe('a-b.pdf');
    expect(uniqueNames(['-a.pdf', 'a.pdf'])).toEqual(['a.pdf', 'a-2.pdf']);
  });
  it('falls back for empty names', () => {
    expect(safeName('')).toBe('file');
  });
  it('makes names unique within a call', () => {
    expect(uniqueNames(['a.pdf', 'a.pdf', 'a.pdf', 'b.pdf'])).toEqual(['a.pdf', 'a-2.pdf', 'a-3.pdf', 'b.pdf']);
  });
});

describe('walkFiles', () => {
  // A path -> type table standing in for MemoryFs.
  const tree: Record<string, 'file' | 'dir' | 'symlink'> = {
    '/b.txt': 'file', '/out': 'dir', '/out/x.bin': 'file', '/out/deep': 'dir', '/out/deep/y': 'file', '/link': 'symlink', '/a.txt': 'file',
  };
  const fs = {
    list: (p: string) => Object.keys(tree)
      .filter(k => k.slice(0, k.lastIndexOf('/')) === (p === '/' ? '' : p))
      .map(k => k.slice(k.lastIndexOf('/') + 1)),
    stat: (p: string) => (tree[p] ? { type: tree[p] } : undefined),
  };
  it('lists regular files recursively, sorted, relative to the root, without links', () => {
    expect(walkFiles(fs)).toEqual(['a.txt', 'b.txt', 'out/deep/y', 'out/x.bin']);
  });
  it('returns nothing for an empty share', () => {
    expect(walkFiles({ list: () => [], stat: () => undefined })).toEqual([]);
  });
});

describe('checkInputSize in Indonesian', () => {
  it('localizes the message', () => {
    expect(checkInputSize(151e6, true, 'id')).toBe('File terlalu besar untuk mesin Linux beta di perangkat ini (batas 150 MB).');
    expect(checkInputSize(501e6, false, 'en')).toMatch(/^File is too large/);
  });
});

describe('ENGINE_TOOL_IDS', () => {
  it('lists every needsIsolation tool and only registered tools', () => {
    const ids = new Set(tools.map(t => t.id));
    for (const id of ENGINE_TOOL_IDS) expect(ids.has(id)).toBe(true);
    for (const t of tools.filter(t => t.needsIsolation)) expect(ENGINE_TOOL_IDS).toContain(t.id);
  });
  it('matches EN and ID tool pages only', () => {
    expect(isEngineToolPath('/tools/gpg-tool/')).toBe(true);
    expect(isEngineToolPath('/id/tools/zip')).toBe(true);
    expect(isEngineToolPath('/tools/json-formatter/')).toBe(false);
    expect(isEngineToolPath('/')).toBe(false);
    expect(isEngineToolPath('/tools/gpg-tool/extra/')).toBe(false);
  });
});

describe('quickSupport', () => {
  const fn = () => {};
  it('is ok with WebAssembly, BigInt and JSPI', () => {
    expect(quickSupport({ WebAssembly: { instantiate: fn, Suspending: fn, promising: fn }, BigInt: fn })).toEqual({ ok: true });
  });
  it('reports missing JSPI with the SDK wording', () => {
    expect(quickSupport({ WebAssembly: { instantiate: fn }, BigInt: fn })).toEqual({
      ok: false, reason: 'WebAssembly.Suspending and WebAssembly.promising not defined (no JSPI)',
    });
    expect(quickSupport({ WebAssembly: { instantiate: fn, Suspending: fn }, BigInt: fn })).toEqual({
      ok: false, reason: 'WebAssembly.promising not defined (no JSPI)',
    });
  });
  it('reports missing WebAssembly and BigInt', () => {
    expect(quickSupport({})).toEqual({
      ok: false, reason: 'WebAssembly is unavailable; BigInt is required for 64-bit WebAssembly values',
    });
  });
});

describe('anySignal', () => {
  const withoutAny = <T>(f: () => T): T => {
    const any = (AbortSignal as { any?: unknown }).any;
    (AbortSignal as { any?: unknown }).any = undefined;
    try { return f(); } finally { (AbortSignal as { any?: unknown }).any = any; }
  };
  it('returns the first signal when there is no second', () => {
    const a = new AbortController();
    expect(anySignal(a.signal)[0]).toBe(a.signal);
  });
  it('aborts on either signal', () => {
    for (const useAny of [true, false]) {
      const a = new AbortController(); const b = new AbortController();
      const [s1] = useAny ? anySignal(a.signal, b.signal) : withoutAny(() => anySignal(a.signal, b.signal));
      b.abort();
      expect(s1.aborted).toBe(true);
      const c = new AbortController(); const d = new AbortController();
      const [s2] = useAny ? anySignal(c.signal, d.signal) : withoutAny(() => anySignal(c.signal, d.signal));
      c.abort();
      expect(s2.aborted).toBe(true);
    }
  });
  it('the fallback drops its listener on the long-lived signal when released', () => {
    const a = new AbortController();
    const add = vi.spyOn(a.signal, 'addEventListener');
    const remove = vi.spyOn(a.signal, 'removeEventListener');
    const b = new AbortController();
    const [s, release] = withoutAny(() => anySignal(a.signal, b.signal));
    release();
    expect(remove).toHaveBeenCalledWith('abort', add.mock.calls[0][1]);
    a.abort();
    expect(s.aborted).toBe(false);
  });
});

describe('dockerNetSpec', () => {
  it('points the relay and routes at the origin', () => {
    const n = dockerNetSpec('https://goodwebtools.com');
    expect(n.kind).toBe('net');
    expect(n.backend.servers).toBe('wss://goodwebtools.com/api/wisp');
    expect(n.backend.routes['docker.io.reg.gwt']).toBe('https://goodwebtools.com/oci/docker.io');
    expect(n.backend.routes['registry.npmjs.org.pkg.gwt']).toBe('https://goodwebtools.com/pkg/npm');
  });
  it('uses ws:// for an http origin', () => {
    expect(dockerNetSpec('http://localhost:4321').backend.servers).toBe('ws://localhost:4321/api/wisp');
  });
});

describe('profileKernelOptions', () => {
  const env = { origin: 'https://goodwebtools.com', coarsePointer: false };
  it('default: gwt-1 image only, no net, no disks, no memory override', () => {
    expect(profileKernelOptions('default', env)).toEqual({ distro: UNKERNEL_IMAGE });
  });
  it('docker: image, net, 2048 MiB and the scratch snapshot disk', () => {
    const o = profileKernelOptions('docker', env);
    expect(o).toMatchObject({ distro: UNKERNEL_DOCKER_IMAGE, memoryMiB: 2048, net: dockerNetSpec(env.origin) });
    expect(o).toHaveProperty('disks', [{ kind: 'data', template: 'bundled', mode: 'snapshot', snapshotLimit: -1, name: 'gwt-docker-scratch' }]);
  });
  it('docker: 1536 MiB on touch devices', () => {
    expect((profileKernelOptions('docker', { ...env, coarsePointer: true }) as { memoryMiB: number }).memoryMiB).toBe(1536);
  });
});

describe('keepEngineOnSwap', () => {
  it('keeps docker engines only for the Dockerfile Build page', () => {
    expect(keepEngineOnSwap('docker:', '/tools/dockerfile-build/')).toBe(true);
    expect(keepEngineOnSwap('docker:', '/id/tools/dockerfile-build')).toBe(true);
    expect(keepEngineOnSwap('docker:', '/tools/gpg-tool/')).toBe(false);
    expect(keepEngineOnSwap('docker:', '/tools/json-formatter/')).toBe(false);
  });
  it('keeps default engines for other engine tools but not the docker page', () => {
    expect(keepEngineOnSwap('', '/tools/gpg-tool/')).toBe(true);
    expect(keepEngineOnSwap('su', '/id/tools/esp-flasher/')).toBe(true);
    expect(keepEngineOnSwap('', '/tools/dockerfile-build/')).toBe(false);
    expect(keepEngineOnSwap('s', '/id/tools/dockerfile-build/')).toBe(false);
  });
  it('keeps nothing for a non-engine page or an unknown destination', () => {
    expect(keepEngineOnSwap('', '/')).toBe(false);
    expect(keepEngineOnSwap('', undefined)).toBe(false);
    expect(keepEngineOnSwap('docker:', undefined)).toBe(false);
  });
});

describe('shellSpawnOptions', () => {
  it('runs docker profile shells as root', () => {
    expect(shellSpawnOptions('docker', { cols: 80, rows: 24 })).toEqual({ cwd: '/mnt/io', user: 'root', cols: 80, rows: 24 });
  });
  it('passes no user on the default profile', () => {
    const o = shellSpawnOptions('default');
    expect(o).toEqual({ cwd: '/mnt/io' });
    expect('user' in o).toBe(false);
  });
});

describe('terminal network profiles', () => {
  const env = { origin: 'https://goodwebtools.com', coarsePointer: false };
  it('package sources use the allowlist relay; open web uses /api/wisp-web; both route npm', () => {
    expect(terminalNetSpec(env.origin, 'net-pkg').backend.servers).toBe('wss://goodwebtools.com/api/wisp');
    expect(terminalNetSpec(env.origin, 'net-web').backend.servers).toBe('wss://goodwebtools.com/api/wisp-web');
    expect(terminalNetSpec(env.origin, 'net-pkg').backend.routes['registry.npmjs.org.pkg.gwt']).toBe('https://goodwebtools.com/pkg/npm');
  });
  it('boots the gwt-1 image with the matching network', () => {
    expect(profileKernelOptions('net-pkg', env)).toEqual({ distro: UNKERNEL_IMAGE, net: terminalNetSpec(env.origin, 'net-pkg') });
    expect(profileKernelOptions('net-web', env)).toEqual({ distro: UNKERNEL_IMAGE, net: terminalNetSpec(env.origin, 'net-web') });
  });
  it('gives a root shell when the network is on (apk needs it)', () => {
    expect(shellSpawnOptions('net-pkg')).toEqual({ cwd: '/mnt/io', user: 'root' });
    expect(shellSpawnOptions('net-web').user).toBe('root');
    expect(shellSpawnOptions('default').user).toBeUndefined();
  });
  it('pool keys round-trip, and the default key is unchanged', () => {
    expect(engineKey({ profile: 'default', serial: true, usb: false })).toBe('s');
    expect(engineKey({ profile: 'docker', serial: false, usb: false })).toBe('docker:');
    expect(engineKey({ profile: 'net-web', serial: false, usb: false })).toBe('net-web:');
    for (const k of ['', 'su', 'docker:', 'net-pkg:', 'net-web:s']) expect(engineKey(parseEngineKey(k))).toBe(k);
    expect(parseEngineKey('net-pkg:').profile).toBe('net-pkg');
  });
  it('a networked terminal engine lives only on the Linux Terminal page', () => {
    expect(keepEngineOnSwap('net-pkg:', '/tools/linux-terminal/')).toBe(true);
    expect(keepEngineOnSwap('net-web:', '/id/tools/linux-terminal')).toBe(true);
    expect(keepEngineOnSwap('net-pkg:', '/tools/gpg-tool/')).toBe(false);
    expect(keepEngineOnSwap('net-web:', '/tools/dockerfile-build/')).toBe(false);
  });
});
