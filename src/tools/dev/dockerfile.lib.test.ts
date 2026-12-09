import { describe, it, expect } from 'vitest';
import { PLATFORMS, validateBuild, buildArgv, contextFiles, parseResult, classifyFailure, thrownKind, type ValidBuild } from './dockerfile.lib';

const base = { dockerfile: 'FROM alpine\n', tag: '', buildArgs: '', target: '', platform: 'linux/amd64' };
const ok = (o: Partial<typeof base> = {}) => validateBuild({ ...base, ...o });

describe('validateBuild', () => {
  it('defaults the tag and accepts the minimum', () => {
    expect(ok()).toEqual({ ok: true, tag: 'gwt-build:latest', buildArgs: [], target: null });
  });
  it('knows the four platforms', () => {
    expect(PLATFORMS).toEqual(['linux/amd64', 'linux/arm64', 'linux/386', 'linux/arm/v7']);
    for (const p of PLATFORMS) expect(ok({ platform: p }).ok).toBe(true);
    expect(ok({ platform: 'linux/riscv64' })).toEqual({ ok: false, field: 'platform' });
  });
  it('rejects empty and over-1MB Dockerfiles', () => {
    expect(ok({ dockerfile: '  \n' })).toEqual({ ok: false, field: 'dockerfile' });
    expect(ok({ dockerfile: 'a'.repeat(1024 * 1024) }).ok).toBe(true);
    expect(ok({ dockerfile: 'a'.repeat(1024 * 1024 + 1) })).toEqual({ ok: false, field: 'dockerfile' });
  });
  it('checks tags', () => {
    expect(ok({ tag: 'me/app:1.2_x-y' })).toMatchObject({ ok: true, tag: 'me/app:1.2_x-y' });
    for (const t of ['Upper', 'a b', '-x', 'a:', 'a::b', '--rm', 'a//b']) expect(ok({ tag: t })).toEqual({ ok: false, field: 'tag' });
  });
  it('checks target', () => {
    expect(ok({ target: 'build-1.x' })).toMatchObject({ target: 'build-1.x' });
    expect(ok({ target: 'a b' })).toEqual({ ok: false, field: 'target' });
    expect(ok({ target: 'a'.repeat(65) })).toEqual({ ok: false, field: 'target' });
  });
  it('parses build args, one KEY=VALUE per line', () => {
    expect(ok({ buildArgs: 'A=1\r\n\nB=x=y\nC=' })).toMatchObject({ buildArgs: [['A', '1'], ['B', 'x=y'], ['C', '']] });
    for (const b of ['NOEQUALS', '1A=x', 'A-B=x', '=x']) expect(ok({ buildArgs: b })).toEqual({ ok: false, field: 'buildArgs' });
  });
});

describe('buildArgv', () => {
  const v = (o: Partial<ValidBuild> = {}): ValidBuild => ({ ok: true, tag: 't:1', buildArgs: [], target: null, ...o });
  it('builds the minimal call', () => {
    expect(buildArgv(v(), 'linux/arm/v7')).toEqual(['/usr/share/gwt/build.sh', 'linux/arm/v7', 't:1', 'Dockerfile', 'ctx', 'out']);
  });
  it('adds target, build args and an archive context; values stay single arguments', () => {
    expect(buildArgv(v({ target: 'prod', buildArgs: [['A', 'x y; rm -rf /'], ['B', '']] }), 'linux/amd64', 'ctx.tar.gz')).toEqual([
      '/usr/share/gwt/build.sh', 'linux/amd64', 't:1', 'Dockerfile', 'ctx.tar.gz', 'out',
      '--target', 'prod', '--build-arg', 'A=x y; rm -rf /', '--build-arg', 'B=',
    ]);
  });
});

describe('contextFiles', () => {
  const f = (path: string, n = 1) => ({ path, bytes: new Uint8Array(n) });
  it('prefixes ctx/', () => {
    const r = contextFiles([f('a.txt'), f('src/b.ts'), f('./c')]);
    expect(r.ok && Object.keys(r.files)).toEqual(['ctx/a.txt', 'ctx/src/b.ts', 'ctx/c']);
  });
  it('gives an empty context a placeholder .dockerignore so ctx/ exists', () => {
    const r = contextFiles([]);
    expect(r.ok && Object.keys(r.files)).toEqual(['ctx/.dockerignore']);
    expect(r.ok && r.files['ctx/.dockerignore'].length).toBe(0);
    const some = contextFiles([f('a')]);
    expect(some.ok && Object.keys(some.files)).toEqual(['ctx/a']);
  });
  it('refuses traversal, absolute and backslash names', () => {
    for (const p of ['../x', 'a/../../x', '/etc/passwd', 'a\\b', '', 'a/..']) {
      expect(contextFiles([f('ok'), f(p)])).toEqual({ ok: false, reason: 'traversal' });
    }
  });
  it('allows exactly 200 MB and refuses one byte more', () => {
    const mb = 1024 * 1024;
    expect(contextFiles([f('a', 100 * mb), f('b', 100 * mb)]).ok).toBe(true);
    expect(contextFiles([f('a', 100 * mb), f('b', 100 * mb + 1)])).toEqual({ ok: false, reason: 'too-big' });
  });
});

describe('parseResult', () => {
  const line = 'GWT-RESULT {"size":123,"digest":"sha256:abc","arch":"arm","os":"linux","tag":"t:1"}';
  it('reads the last result line', () => {
    expect(parseResult(`GWT-STEP x\nGWT-RESULT {"size":1}\n${line}\n`)).toEqual({ size: 123, digest: 'sha256:abc', arch: 'arm', tag: 't:1' });
  });
  it('returns null without a valid result', () => {
    expect(parseResult('')).toBeNull();
    expect(parseResult('GWT-RESULT {nope')).toBeNull();
    expect(parseResult('GWT-RESULT {"size":"1"}')).toBeNull();
  });
});

describe('classifyFailure', () => {
  const step = (cmd: string, code = 56) => `Error: building at STEP "RUN ${cmd}": exit status ${code}`;
  it('driver codes win', () => {
    expect(classifyFailure('no space left on device', 4)).toEqual({ kind: 'engine' });
    expect(classifyFailure('GWT-ERROR 6 bad archive', 6)).toEqual({ kind: 'context' });
  });
  it('names a blocked host from busybox wget', () => {
    const log = 'Connecting to example.com (198.18.0.2:80)\nwget: error getting response: Connection reset by peer\n' + step('wget http://example.com/x', 1);
    expect(classifyFailure(log, 1)).toEqual({ kind: 'blocked-host', host: 'example.com' });
  });
  it('names a blocked host from the failing RUN line (curl 56 and 35)', () => {
    const cmd = 'curl -sS http://example.com/ && echo unreachable';
    expect(classifyFailure(`curl: (56) Recv failure: Connection reset by peer\n${step(cmd)}`, 56)).toEqual({ kind: 'blocked-host', host: 'example.com' });
    expect(classifyFailure(`curl: (35) Recv failure: Connection reset by peer\n${step('curl https://example.com/')}`, 35)).toEqual({ kind: 'blocked-host', host: 'example.com' });
  });
  it('names a blocked host from git', () => {
    const log = "fatal: unable to access 'https://gitlab.com/gitlab-org/gitlab-foss.git/': Recv failure: Connection reset by peer";
    expect(classifyFailure(log, 128)).toEqual({ kind: 'blocked-host', host: 'gitlab.com' });
  });
  it('names a blocked host from apk', () => {
    const log = 'fetching http://mirror.example.org/alpine/v3.20/main: network connection aborted';
    expect(classifyFailure(log, 1)).toEqual({ kind: 'blocked-host', host: 'mirror.example.org' });
  });
  it('treats a direct npm registry reset as blocked (route bypassed)', () => {
    const log = 'npm error network request to https://registry.npmjs.org/left-pad failed, reason: read ECONNRESET';
    expect(classifyFailure(log, 1)).toEqual({ kind: 'blocked-host', host: 'registry.npmjs.org' });
  });
  it('a reset against an allowed or .gwt host, or no host, is a network failure', () => {
    expect(classifyFailure(step('curl https://github.com/x') + '\ncurl: (56) Recv failure: Connection reset by peer', 56)).toEqual({ kind: 'network' });
    expect(classifyFailure('npm error network request to https://registry.npmjs.org.pkg.gwt/x failed, reason: read ECONNRESET', 1)).toEqual({ kind: 'network' });
    expect(classifyFailure('read: Connection reset by peer', 1)).toEqual({ kind: 'network' });
  });
  it('detects auth and rate from registry errors', () => {
    expect(classifyFailure('Error: creating build container: unable to copy from source docker://x/y: reading manifest latest in docker.io/x/y: unauthorized: authentication required', 125)).toEqual({ kind: 'auth' });
    expect(classifyFailure('Error: initializing source docker://x/y: invalid status code from registry 401 (Unauthorized)', 125)).toEqual({ kind: 'auth' });
    expect(classifyFailure('reading manifest latest: toomanyrequests: You have reached your pull rate limit', 125)).toEqual({ kind: 'rate' });
    expect(classifyFailure('invalid status code from registry 429 (Too Many Requests)', 125)).toEqual({ kind: 'rate' });
  });
  it('maps the logs of real relay runs (wrangler dev, Task 8)', () => {
    const pull = 'Error: creating build container: unable to copy from source docker://alpine:3.20: initializing source docker://alpine:3.20: fetching manifest 3.20 in docker.io.reg.gwt/library/alpine: ';
    expect(classifyFailure('Error: creating build container: unable to copy from source docker://gwt-no-such-user/no-such-image:1: initializing source docker://gwt-no-such-user/no-such-image:1: reading manifest 1 in docker.io.reg.gwt/gwt-no-such-user/no-such-image: authentication required', 125)).toEqual({ kind: 'auth' });
    expect(classifyFailure(`${pull}pinging container registry docker.io.reg.gwt: StatusCode: 429, "{\\"error\\":\\"rate\\"}"`, 125)).toEqual({ kind: 'rate' });
    expect(classifyFailure('Connecting to example.com (198.18.0.2:443)\nssl_client: SSL_connect\nwget: error getting response: Connection reset by peer\nError: building at STEP "RUN wget https://example.com": exit status 1', 1)).toEqual({ kind: 'blocked-host', host: 'example.com' });
  });
  it('maps a relay that is paused or down (503, 502, 504 from the routes) to network', () => {
    const pull = 'Error: creating build container: unable to copy from source docker://alpine:3.20: initializing source docker://alpine:3.20: fetching manifest 3.20 in docker.io.reg.gwt/library/alpine: ';
    expect(classifyFailure(`${pull}pinging container registry docker.io.reg.gwt: received unexpected HTTP status: 503 Service Unavailable`, 125)).toEqual({ kind: 'network' });
    expect(classifyFailure(`${pull}reading manifest 3.20 in docker.io.reg.gwt/library/alpine: received unexpected HTTP status: 502 Bad Gateway`, 125)).toEqual({ kind: 'network' });
    expect(classifyFailure(`${pull}StatusCode: 504, ""`, 125)).toEqual({ kind: 'network' });
    expect(classifyFailure('npm error 503 Service Unavailable - GET http://registry.npmjs.org.pkg.gwt/left-pad', 1)).toEqual({ kind: 'network' });
  });
  it('detects oom and disk', () => {
    expect(classifyFailure('/bin/sh: line 1:  12 Killed   gcc big.c', 137)).toEqual({ kind: 'oom' });
    expect(classifyFailure('FATAL: out of memory', 1)).toEqual({ kind: 'oom' });
    expect(classifyFailure('write /x: no space left on device', 1)).toEqual({ kind: 'disk' });
    expect(classifyFailure('npm ERR! code ENOSPC', 1)).toEqual({ kind: 'disk' });
  });
  it('falls back to other', () => {
    expect(classifyFailure(step('exit 3', 3), 3)).toEqual({ kind: 'other' });
  });
});

describe('thrownKind', () => {
  it('maps relay and socket wording to network', () => {
    expect(thrownKind('HTTP 503 from relay', true)).toBe('network');
    expect(thrownKind('WebSocket closed', true)).toBe('network');
  });
  it('uses engine before boot and other after', () => {
    expect(thrownKind('kernel panic', false)).toBe('engine');
    expect(thrownKind('kernel panic', true)).toBe('other');
  });
});

describe('acknowledgement copy', () => {
  it('says plainly what the relay and our server can see (EN and ID)', async () => {
    const { DOCKERFILE_COPY } = await import('./dockerfile.copy');
    const en = DOCKERFILE_COPY.en.ackPrivacy;
    expect(en).not.toMatch(/not the contents/i);
    expect(en).toMatch(/plain-HTTP/);
    expect(en).toMatch(/image pulls and npm packages are fetched by our server in the clear/);
    const id = DOCKERFILE_COPY.id.ackPrivacy;
    expect(id).not.toMatch(/tidak isi lalu lintas/);
    expect(id).toMatch(/HTTP biasa/);
    expect(id).toMatch(/paket npm/);
    expect(id).not.toMatch(/\balat\b/);
  });
});
