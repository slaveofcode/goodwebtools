import { describe, it, expect } from 'vitest';
import { createFakeEngine, FAKE_PROMPT } from './fake';

describe('createFakeEngine', () => {
  const e = createFakeEngine([{ match: '^convert a\\.png', stdout: 'hi', exitCode: 0, files: { 'o.jpg': new Uint8Array([9]) } }]);
  it('matches cmd + args and returns only requested existing outputs', async () => {
    const r = await e.run('convert', ['a.png', 'o.jpg'], { outputs: ['o.jpg', 'missing'] });
    expect(r.stdout).toBe('hi');
    expect(Object.keys(r.files)).toEqual(['o.jpg']);
  });
  it('returns rule files under outputDir keyed relative to it', async () => {
    const f = createFakeEngine([{ match: '^7zz x', files: { 'out/a.txt': new Uint8Array([1]), 'out/sub/b.txt': new Uint8Array([2]), 'x.bin': new Uint8Array([3]) } }]);
    const r = await f.run('7zz', ['x'], { outputDir: 'out' });
    expect(Object.keys(r.files).sort()).toEqual(['a.txt', 'sub/b.txt']);
  });
  it('returns exit 127 when no rule matches', async () => {
    const r = await e.run('nope', []);
    expect(r.exitCode).toBe(127);
    expect(r.stderr).toContain('nope');
  });
});

/** Everything the shell printed until it ends or `n` chunks arrived. */
async function read(out: ReadableStream<Uint8Array>, n = Infinity): Promise<string> {
  const reader = out.getReader();
  let s = '';
  for (let i = 0; i < n; i++) {
    const { done, value } = await reader.read();
    if (done) break;
    s += new TextDecoder().decode(value);
  }
  reader.releaseLock();
  return s;
}

describe('fake shell', () => {
  it('echoes typed input and answers echo, ls and rules, then ends on exit', async () => {
    const e = createFakeEngine([{ match: '^uname', stdout: 'Linux\n' }]);
    e.putFile('b.txt', new Uint8Array([1]));
    e.putFile('a.txt', new Uint8Array([2]));
    const sh = e.spawnShell();
    await sh.write('echo hi\r');
    await sh.write('uname -a\r');
    await sh.write('ls\r');
    await sh.write('nope\r');
    await sh.write('exit\r');
    expect(await read(sh.output)).toBe(
      FAKE_PROMPT + 'echo hi\r\nhi\r\n' + FAKE_PROMPT +
      'uname -a\r\nLinux\r\n' + FAKE_PROMPT +
      'ls\r\na.txt\r\nb.txt\r\n' + FAKE_PROMPT +
      'nope\r\nsh: nope: not found\r\n' + FAKE_PROMPT +
      'exit\r\n',
    );
  });
  it('erases on backspace', async () => {
    const sh = createFakeEngine([]).spawnShell();
    await sh.write('echo hx\x7fi\r');
    expect(await read(sh.output, 2)).toBe(FAKE_PROMPT + 'echo hx\b \bi\r\nhi\r\n' + FAKE_PROMPT);
  });
  it('keeps uploaded files readable and listed', () => {
    const e = createFakeEngine([]);
    e.putFile('z.bin', new Uint8Array([7]));
    expect(e.listFiles()).toEqual(['z.bin']);
    expect([...e.readFile('z.bin')]).toEqual([7]);
    expect(() => e.readFile('missing')).toThrow(/missing/);
  });

  it('streams output to onOutput and records a serial port', async () => {
    const e = createFakeEngine([{ match: '^esptool', stdout: 'out\n', stderr: 'err\n' }]);
    const chunks: string[] = [];
    await e.run('esptool', ['x'], { onOutput: (c) => chunks.push(c) });
    expect(chunks.join('')).toBe('out\nerr\n');
    const port = { fake: true };
    const detach = await e.attachSerial(port);
    expect(e.serialPorts).toEqual([port]);
    await detach();
    expect(e.serialPorts).toEqual([]);
  });

  it('records an attached USB device until detached', async () => {
    const e = createFakeEngine([]);
    const dev = { fake: 'usb' };
    const detach = await e.attachUsb(dev);
    expect(e.usbDevices).toEqual([dev]);
    await detach();
    expect(e.usbDevices).toEqual([]);
  });

  it('records the commands it runs, in order, and honours an abort during a delay', async () => {
    const e = createFakeEngine([{ match: '^slow', delayMs: 5000 }, { match: '^a' }]);
    await e.run('a', ['1']);
    const ac = new AbortController();
    const p = e.run('slow', [], { signal: ac.signal });
    ac.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(e.calls).toEqual(['a 1', 'slow']);
  });
});

describe('fake engine lines', () => {
  it('delivers each line as its own chunk', async () => {
    const e = createFakeEngine([{ match: '^build', lines: ['a\n', 'b\n', 'c\n'], delayMs: 30 }]);
    const chunks: string[] = [];
    await e.run('build', [], { onOutput: (c) => chunks.push(c) });
    expect(chunks).toEqual(['a\n', 'b\n', 'c\n']);
  });
  it('stops streaming when aborted', async () => {
    const e = createFakeEngine([{ match: '^build', lines: ['a\n', 'b\n', 'c\n'], delayMs: 300 }]);
    const chunks: string[] = [];
    const ac = new AbortController();
    const p = e.run('build', [], { signal: ac.signal, onOutput: (c) => { chunks.push(c); ac.abort(); } });
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(chunks).toEqual(['a\n']);
  });
});
