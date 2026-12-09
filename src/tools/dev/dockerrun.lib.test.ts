import { describe, it, expect } from 'vitest';
import {
  RUN_DRIVER, METHODS, SHELL_LINE, SERVE_LINE, MAX_REQUEST_BODY, MAX_RESPONSE_BODY, MAX_FILE_DOWNLOAD, MAX_PREVIEW,
  REQUEST_TIMEOUT_S, MAX_TIMEOUT_S,
  splitCommand, loadArgv, execArgv, requestArgv, lsArgv, getArgv, inspectArgv, stopArgv,
  validatePort, validatePath, parseLoad, parseResponse, parseInspect, defaultPort, parseLs, testVerdict, runErrorKind,
  ptyExitCode, outputMatcher, RUN_MAX_OUTPUT,
} from './dockerrun.lib';

const enc = (s: string) => new TextEncoder().encode(s);

describe('constants', () => {
  it('names the driver, the methods, the caps and the pty lines', () => {
    expect(RUN_DRIVER).toBe('/usr/share/gwt/run.sh');
    expect(METHODS).toEqual(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
    expect([MAX_REQUEST_BODY, MAX_RESPONSE_BODY, MAX_FILE_DOWNLOAD, MAX_PREVIEW]).toEqual([10 * 2 ** 20, 5 * 2 ** 20, 100 * 2 ** 20, 256 * 2 ** 10]);
    expect([REQUEST_TIMEOUT_S, MAX_TIMEOUT_S]).toEqual([30, 120]);
    expect(SHELL_LINE).toBe('exec sh /usr/share/gwt/run.sh shell\n');
    expect(SERVE_LINE).toBe('exec sh /usr/share/gwt/run.sh serve\n');
  });
});

describe('splitCommand', () => {
  it('splits on whitespace and honours quotes and escapes', () => {
    expect(splitCommand('echo "a b" c')).toEqual(['echo', 'a b', 'c']);
    expect(splitCommand("sh -c 'exit 3'")).toEqual(['sh', '-c', 'exit 3']);
    expect(splitCommand('a\\ b')).toEqual(['a b']);
    expect(splitCommand('"say \\"hi\\" \\\\ there"')).toEqual(['say "hi" \\ there']);
    expect(splitCommand("'a\\b'")).toEqual(['a\\b']);
    expect(splitCommand('x "" y')).toEqual(['x', '', 'y']);
  });
  it('returns null on an unbalanced quote and [] for blank', () => {
    expect(splitCommand('"x')).toBeNull();
    expect(splitCommand("'x")).toBeNull();
    expect(splitCommand('  ')).toEqual([]);
  });
});

describe('argv builders', () => {
  it('load, ls, get, inspect, stop', () => {
    expect(loadArgv('out/image.tar', 'app:1')).toEqual([RUN_DRIVER, 'load', 'out/image.tar', 'app:1']);
    expect(lsArgv('/etc')).toEqual([RUN_DRIVER, 'ls', '/etc']);
    expect(getArgv('/etc/os-release', 'dl/f')).toEqual([RUN_DRIVER, 'get', '/etc/os-release', 'dl/f']);
    expect(inspectArgv()).toEqual([RUN_DRIVER, 'inspect']);
    expect(stopArgv()).toEqual([RUN_DRIVER, 'stop']);
  });
  it('exec: the default command, or a command with options', () => {
    expect(execArgv({})).toEqual([RUN_DRIVER, 'exec', '--']);
    expect(execArgv({ cmd: ['ls', '-la'], workdir: '/app', env: [['A', '1 2'], ['B', '']] }))
      .toEqual([RUN_DRIVER, 'exec', '--workdir', '/app', '--env', 'A=1 2', '--env', 'B=', '--', 'ls', '-la']);
  });
  it('request: a localhost URL, headers, data file and timeout', () => {
    expect(requestArgv({ method: 'POST', port: 8080, path: '/api?q=1', outDir: 'out', headers: [['X-A', '1']], dataFile: 'req.body', timeoutS: 30 }))
      .toEqual([RUN_DRIVER, 'request', 'POST', 'http://localhost:8080/api?q=1', 'out', '--header', 'X-A: 1', '--data-file', 'req.body', '--timeout', '30']);
    expect(requestArgv({ method: 'GET', port: 80, path: '/', outDir: 'o', headers: [], timeoutS: 5 }))
      .toEqual([RUN_DRIVER, 'request', 'GET', 'http://localhost:80/', 'o', '--timeout', '5']);
  });
});

describe('validation', () => {
  it('validatePort takes an integer 1-65535', () => {
    expect(validatePort('0')).toBeNull();
    expect(validatePort('65536')).toBeNull();
    expect(validatePort('8a')).toBeNull();
    expect(validatePort('')).toBeNull();
    expect(validatePort('8080')).toBe(8080);
    expect(validatePort(' 80 ')).toBe(80);
  });
  it('validatePath wants an absolute path without whitespace or control characters', () => {
    expect(validatePath('/a b')).toBe(false);
    expect(validatePath('a')).toBe(false);
    expect(validatePath('/a\u0001')).toBe(false);
    expect(validatePath(`/${'x'.repeat(2048)}`)).toBe(false);
    expect(validatePath('/api/v1?q=a&b=%20')).toBe(true);
  });
});

describe('parseLoad', () => {
  it('reads the last GWT-RUN line', () => {
    expect(parseLoad('noise\nGWT-RUN {"container":"gwt-run","arch":"amd64","os":"linux"}\n')).toEqual({ arch: 'amd64', os: 'linux' });
    expect(parseLoad('nothing')).toBeNull();
    expect(parseLoad('GWT-RUN {bad')).toBeNull();
  });
});

describe('parseResponse', () => {
  it('maps curl 7 to refused and 28 to timeout', () => {
    const none = new Uint8Array();
    expect(parseResponse('GWT-RESPONSE {"status":0,"time":0,"size":0,"truncated":false,"curl":7}\n', none, none)).toEqual({ error: 'refused', curl: 7 });
    expect(parseResponse('GWT-RESPONSE {"status":0,"time":30.001,"size":0,"truncated":false,"curl":28}\n', none, none)).toEqual({ error: 'timeout', curl: 28 });
    expect(parseResponse('GWT-RESPONSE {"status":0,"time":0,"size":0,"truncated":false,"curl":52}\n', none, none)).toEqual({ error: 'other', curl: 52 });
    expect(parseResponse('', none, none)).toEqual({ error: 'other', curl: -1 });
  });
  it('reads the last header block (after 100 Continue)', () => {
    const body = enc('{"ok":true}');
    const r = parseResponse(
      'GWT-RESPONSE {"status":201,"time":0.0125,"size":11,"truncated":false,"curl":0}\n',
      enc('HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 201 Created\r\nContent-Type: application/json\r\n\r\n'),
      body,
    );
    expect(r).toEqual({ status: 201, statusText: 'Created', headers: [['Content-Type', 'application/json']], body, timeMs: 13, truncated: false });
  });
  it('keeps a response with a status even when curl stopped later, and marks truncation', () => {
    const r = parseResponse(
      'GWT-RESPONSE {"status":200,"time":1,"size":6000000,"truncated":true,"curl":0}\n',
      enc('HTTP/1.0 200 OK\nX-A: 1\nX-B:  two words \n\n'),
      enc('x'),
    );
    expect(r).toMatchObject({ status: 200, statusText: 'OK', headers: [['X-A', '1'], ['X-B', 'two words']], truncated: true, timeMs: 1000 });
  });
});

// Trimmed from buildah 1.44's `inspect --type image` (run.sh inspect).
const INSPECT = `GWT-INSPECT ${JSON.stringify({
  Type: 'buildah 0.0.1',
  FromImageID: '352e133d47de65d0a161b69c4aaaca2d27ec7007e43769ce151acfaa2b8e07c4',
  Manifest: '{"schemaVersion":2,"mediaType":"application/vnd.docker.distribution.manifest.v2+json","config":{"mediaType":"application/vnd.docker.container.image.v1+json","size":1332,"digest":"sha256:352e133d47de65d0a161b69c4aaaca2d27ec7007e43769ce151acfaa2b8e07c4"},"layers":[{"mediaType":"application/vnd.docker.image.rootfs.diff.tar.gzip","size":4341760,"digest":"sha256:6d0cc19a6875e48bdb50fd93fbd8c4ba85d1024d1a35552a1f61e1e286c39afd"}]}',
  OCIv1: {
    created: '2026-12-09T19:22:31.034822577Z', architecture: 'arm64', os: 'linux', variant: 'v8',
    config: {
      ExposedPorts: { '8080/tcp': {} },
      Env: ['PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', 'A=1'],
      Cmd: ['httpd', '-f', '-p', '8080'],
      WorkingDir: '/www',
      Labels: { 'io.buildah.version': '1.44.0', 'org.example.k': 'v' },
    },
    rootfs: { type: 'layers', diff_ids: ['sha256:6d0cc19a6875e48bdb50fd93fbd8c4ba85d1024d1a35552a1f61e1e286c39afd'] },
  },
})}\n`;

describe('parseInspect and defaultPort', () => {
  it('reads the image config', () => {
    expect(parseInspect(INSPECT)).toEqual({
      entrypoint: null, cmd: ['httpd', '-f', '-p', '8080'],
      env: ['PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', 'A=1'],
      workingDir: '/www', exposedPorts: [8080], user: '',
      labels: { 'io.buildah.version': '1.44.0', 'org.example.k': 'v' },
      layers: 1, size: 4341760,
    });
    expect(parseInspect('no')).toBeNull();
  });
  it('defaultPort: the first TCP exposed port, else 80', () => {
    expect(defaultPort(parseInspect(INSPECT))).toBe(8080);
    expect(defaultPort(null)).toBe(80);
    const udpOnly = INSPECT.replace('"8080/tcp"', '"53/udp"');
    expect(defaultPort(parseInspect(udpOnly))).toBe(80);
  });
});

describe('parseLs', () => {
  it('sorts dirs first, then by name, and keeps link targets', () => {
    const out = [
      'GWT-LS {"name":"b","type":"file","size":3,"mode":"0644","target":null}',
      'GWT-LS {"name":"a","type":"dir","size":4096,"mode":"0755","target":null}',
      'GWT-LS {"name":"c","type":"link","size":1,"mode":"0777","target":"x"}',
      'junk',
    ].join('\n');
    expect(parseLs(out)).toEqual([
      { name: 'a', type: 'dir', size: 4096, mode: '0755' },
      { name: 'b', type: 'file', size: 3, mode: '0644' },
      { name: 'c', type: 'link', size: 1, mode: '0777', target: 'x' },
    ]);
  });
});

describe('testVerdict', () => {
  it('passes on exit 0 and the expected output', () => {
    expect(testVerdict(0, true)).toBe('pass');
    expect(testVerdict(0, false)).toBe('fail');
    expect(testVerdict(1, true)).toBe('fail');
  });
});

describe('runErrorKind', () => {
  it('maps the driver errors', () => {
    expect(runErrorKind('GWT-ERROR 2 no shell in the image', 2)).toBe('no-shell');
    expect(runErrorKind('GWT-ERROR 2 the image has no default command', 2)).toBe('no-default-command');
    expect(runErrorKind('GWT-ERROR 5 no container: start it first', 5)).toBe('no-container');
    expect(runErrorKind('GWT-ERROR 6 no such path', 6)).toBe('path-refused');
    expect(runErrorKind('GWT-ERROR 7 only http://localhost', 7)).toBe('url-refused');
    expect(runErrorKind('GWT-ERROR 4 engine setup failed: x', 4)).toBe('engine');
  });
  it('is null for a program that exited on its own', () => {
    expect(runErrorKind('', 3)).toBeNull();
    expect(runErrorKind('', 0)).toBeNull();
    // A program's own exit 5 without the driver's line is the program's.
    expect(runErrorKind('some output', 5)).toBeNull();
  });
});

describe('ptyExitCode', () => {
  it('reads the code of the driver error line in pty output', () => {
    expect(ptyExitCode('/ # exec sh /usr/share/gwt/run.sh shell\r\nGWT-ERROR 2 no shell in the image\r\n')).toBe(2);
    expect(runErrorKind('GWT-ERROR 2 no shell in the image\r\n'.replace(/\r/g, ''), 2)).toBe('no-shell');
  });
  it('is null without one', () => {
    expect(ptyExitCode('/ # ls\r\nbin  etc\r\n')).toBeNull();
  });
});

describe('outputMatcher', () => {
  it('finds the expected text across chunk boundaries without keeping the output', () => {
    const m = outputMatcher('ready');
    m.feed('...rea');
    expect(m.found()).toBe(false);
    m.feed('dy...');
    expect(m.found()).toBe(true);
  });
  it('is found when nothing is expected', () => {
    expect(outputMatcher(undefined).found()).toBe(true);
  });
});

describe('RUN_MAX_OUTPUT', () => {
  it('caps a run at a few MB', () => {
    expect(RUN_MAX_OUTPUT).toBe(4 * 1024 * 1024);
  });
});
