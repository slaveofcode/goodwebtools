import { describe, it, expect } from 'vitest';
import { repairJson, parseJsonLenient } from './json-repair.lib';

describe('repairJson', () => {
  it('leaves valid JSON untouched', () => {
    const src = '{\n  "a": "b",\n  "n": [1, 2]\n}';
    expect(repairJson(src)).toEqual({ text: src, fixes: [], lineBreaks: 0 });
  });

  it('escapes a raw line break inside a string', () => {
    const r = repairJson('{"id":"1:2345:android:\nabc"}');
    expect(r.text).toBe('{"id":"1:2345:android:\\nabc"}');
    expect(r.fixes).toEqual(['line-breaks']);
    expect(r.lineBreaks).toBe(1);
    expect(JSON.parse(r.text)).toEqual({ id: '1:2345:android:\nabc' });
  });

  it('can drop line breaks inside strings instead, for text a terminal wrapped', () => {
    const r = repairJson('{"id":"1:2345:andr\r\noid","k":"x\ny"}', { lineBreaks: 'remove' });
    expect(JSON.parse(r.text)).toEqual({ id: '1:2345:android', k: 'xy' });
    expect(r.lineBreaks).toBe(2);
  });

  it('counts a CRLF as one line break and keeps it as \\n', () => {
    const r = repairJson('["a\r\nb"]');
    expect(JSON.parse(r.text)).toEqual(['a\nb']);
    expect(r.lineBreaks).toBe(1);
  });

  it('escapes tabs and other control characters inside strings', () => {
    const r = repairJson('["a\tb\u0001c"]');
    expect(JSON.parse(r.text)).toEqual(['a\tb\u0001c']);
    expect(r.fixes).toEqual(['control-chars']);
  });

  it('keeps line breaks between tokens as they are', () => {
    const src = '{\n"a":\n"b"\n}';
    expect(repairJson(src).text).toBe(src);
  });

  it('does not touch escaped quotes or backslashes', () => {
    const r = repairJson('{"q":"say \\"hi\\"\nnow","p":"C:\\\\x"}');
    expect(JSON.parse(r.text)).toEqual({ q: 'say "hi"\nnow', p: 'C:\\x' });
  });

  it('removes comments outside strings but not slashes inside them', () => {
    const r = repairJson('{\n  // note\n  "url": "https://x.io/a", /* why */ "n": 1\n}');
    expect(JSON.parse(r.text)).toEqual({ url: 'https://x.io/a', n: 1 });
    expect(r.fixes).toEqual(['comments']);
  });

  it('removes trailing commas', () => {
    const r = repairJson('{"a":[1,2,],"b":{"c":1,},}');
    expect(JSON.parse(r.text)).toEqual({ a: [1, 2], b: { c: 1 } });
    expect(r.fixes).toEqual(['trailing-commas']);
  });

  it('removes a trailing comma followed by a comment', () => {
    expect(JSON.parse(repairJson('[1, // last\n]').text)).toEqual([1]);
  });

  it('strips a byte-order mark', () => {
    const r = repairJson('\uFEFF{"a":1}');
    expect(r.text).toBe('{"a":1}');
    expect(r.fixes).toEqual(['bom']);
  });
});

describe('parseJsonLenient', () => {
  it('parses valid JSON without reporting fixes', () => {
    expect(parseJsonLenient('{"a":"b"}')).toEqual({ value: { a: 'b' }, fixes: [], lineBreaks: 0 });
  });

  it('parses JSON with a raw line break in a string and reports the fix', () => {
    const r = parseJsonLenient('{"a":"x\ny"}');
    expect(r.value).toEqual({ a: 'x\ny' });
    expect(r.fixes).toEqual(['line-breaks']);
  });

  it('honours the remove option', () => {
    expect(parseJsonLenient('{"a":"x\ny"}', { lineBreaks: 'remove' }).value).toEqual({ a: 'xy' });
  });

  it('throws the original parse error when the repair does not help', () => {
    let original = '';
    try { JSON.parse('{"a": }'); } catch (e) { original = (e as Error).message; }
    expect(() => parseJsonLenient('{"a": }')).toThrow(original);
  });
});
