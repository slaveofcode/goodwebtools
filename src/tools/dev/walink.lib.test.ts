import { describe, it, expect } from 'vitest';
import { normalizePhone, waLink, waButtonHtml, COUNTRIES } from './walink.lib';

const num = (s: string, cc?: string) => { const r = normalizePhone(s, cc); return r.ok ? r.number : r.error; };
const mobile = (s: string) => { const r = normalizePhone(s); return r.ok ? r.mobile : r.error; };

describe('normalizePhone (Indonesia, the default)', () => {
  it('turns a local 08… number into 62…', () => {
    expect(normalizePhone('0812-3456-7890')).toEqual({ ok: true, number: '6281234567890', mobile: true });
  });
  it('accepts +62, 62 and the bare 8… form with spaces, dots and brackets', () => {
    for (const s of ['+62 812 3456 7890', '62 812-3456-7890', '812.3456.7890', '(+62) 81234567890', '0062 812 3456 7890']) {
      expect(num(s), s).toBe('6281234567890');
    }
  });
  it('drops a stray trunk zero after +62', () => {
    expect(num('+62 0812 3456 7890')).toBe('6281234567890');
  });
  it('flags landlines as not mobile but still builds the number', () => {
    expect(normalizePhone('021-555-1234')).toEqual({ ok: true, number: '62215551234', mobile: false });
  });
  it('rejects empty, letters, too short and too long', () => {
    expect(normalizePhone('   ')).toEqual({ ok: false, error: 'empty' });
    expect(normalizePhone('0812abc')).toEqual({ ok: false, error: 'letters' });
    expect(normalizePhone('0812')).toEqual({ ok: false, error: 'tooShort' });
    expect(normalizePhone('08123456789012345')).toEqual({ ok: false, error: 'tooLong' });
  });
});

describe('normalizePhone (other countries)', () => {
  it('prefixes the picked country code and drops the trunk zero', () => {
    expect(num('012-345 6789', '60')).toBe('60123456789'); // Malaysia
    expect(num('07911 123456', '44')).toBe('447911123456'); // UK
    expect(num('9123 4567', '65')).toBe('6591234567'); // Singapore
  });
  it('keeps a number already written with its code', () => {
    expect(num('+1 (415) 555-2671', '62')).toBe('14155552671');
    expect(num('60123456789', '60')).toBe('60123456789');
  });
  it('mobile is only judged for Indonesia', () => {
    expect(mobile('+1 415 555 2671')).toBeUndefined();
  });
});

describe('waLink', () => {
  it('builds a wa.me link without a message', () => {
    expect(waLink('6281234567890')).toBe('https://wa.me/6281234567890');
    expect(waLink('6281234567890', '   ')).toBe('https://wa.me/6281234567890');
  });
  it('URL-encodes the message, including spaces, newlines, & and emoji', () => {
    const link = waLink('6281234567890', 'Halo kak, mau tanya & pesan 2 🍜\nTerima kasih?');
    expect(link).toBe('https://wa.me/6281234567890?text=Halo%20kak%2C%20mau%20tanya%20%26%20pesan%202%20%F0%9F%8D%9C%0ATerima%20kasih%3F');
    expect(decodeURIComponent(new URL(link).searchParams.get('text')!)).toBe('Halo kak, mau tanya & pesan 2 🍜\nTerima kasih?');
  });
});

describe('waButtonHtml', () => {
  it('escapes the link and label', () => {
    const html = waButtonHtml('https://wa.me/62812?text=a%26b', 'Chat <us> & "go"');
    expect(html).toContain('href="https://wa.me/62812?text=a%26b"');
    expect(html).toContain('Chat &lt;us&gt; &amp; &quot;go&quot;');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});

describe('COUNTRIES', () => {
  it('starts with Indonesia and has unique codes', () => {
    expect(COUNTRIES[0]).toMatchObject({ code: '62' });
    expect(new Set(COUNTRIES.map(c => c.iso)).size).toBe(COUNTRIES.length);
    expect(COUNTRIES.every(c => /^\d{1,3}$/.test(c.code))).toBe(true);
  });
});
