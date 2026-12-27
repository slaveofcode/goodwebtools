import { describe, it, expect } from 'vitest';
import { bytesToText, textToBytes, caesar, vigenere, atbash, caesarAll, type Radix } from './text-binary.lib';

describe('textToBytes', () => {
  it('writes UTF-8 in every base', () => {
    expect(textToBytes('Hi', 2)).toBe('01001000 01101001');
    expect(textToBytes('Hi', 16)).toBe('48 69');
    expect(textToBytes('Hi', 8)).toBe('110 151');
    expect(textToBytes('Hi', 10)).toBe('72 105');
    expect(textToBytes('€', 16)).toBe('e2 82 ac');
    expect(textToBytes('😀', 16, ',')).toBe('f0,9f,98,80');
    expect(textToBytes('Hi', 2, '')).toBe('0100100001101001');
    expect(textToBytes('', 2)).toBe('');
  });
});

describe('bytesToText', () => {
  it('reads separated and joined digits', () => {
    expect(bytesToText('01001000 01101001', 2)).toEqual({ text: 'Hi' });
    expect(bytesToText('0100100001101001', 2)).toEqual({ text: 'Hi' });
    expect(bytesToText('1001000 1101001', 2)).toEqual({ text: 'Hi' }); // 7-bit ASCII
    expect(bytesToText('0x48, 0x69', 16)).toEqual({ text: 'Hi' });
    expect(bytesToText('\\x48\\x69', 16)).toEqual({ text: 'Hi' });
    expect(bytesToText('E282AC', 16)).toEqual({ text: '€' });
    expect(bytesToText('110151', 8)).toEqual({ text: 'Hi' });
    expect(bytesToText('72 105', 10)).toEqual({ text: 'Hi' });
    expect(bytesToText('  ', 10)).toEqual({ text: '' });
  });
  it('says what is wrong instead of printing rubbish', () => {
    expect(bytesToText('01002000', 2)).toEqual({ error: 'digit', at: '01002000' });
    expect(bytesToText('010010000', 2)).toEqual({ error: 'length', at: '010010000' });
    expect(bytesToText('72 300', 10)).toEqual({ error: 'range', at: '300' });
    expect(bytesToText('777', 8)).toEqual({ error: 'range', at: '777' });
    expect(bytesToText('ff fe', 16)).toEqual({ error: 'utf8' });
  });
  it('round-trips any text', () => {
    const s = 'Selamat pagi, dunia! ñ 日本 👩‍🚀\nbaris 2\uFEFF';
    for (const r of [2, 8, 10, 16] as Radix[]) expect(bytesToText(textToBytes(s, r), r)).toEqual({ text: s });
    expect(bytesToText(textToBytes(s, 8, ''), 8)).toEqual({ text: s });
  });
});

describe('ciphers', () => {
  it('Caesar shifts letters only and wraps both ways', () => {
    expect(caesar('Hello, World! xyz 123', 3)).toBe('Khoor, Zruog! abc 123');
    expect(caesar('Khoor', -3)).toBe('Hello');
    expect(caesar('abc', 29)).toBe('def');
    expect(caesar('Why did the chicken cross the road?', 13)).toBe('Jul qvq gur puvpxra pebff gur ebnq?');
    expect(caesar('é', 3)).toBe('é');
  });
  it('Vigenère matches the textbook example and skips non-letters', () => {
    expect(vigenere('ATTACKATDAWN', 'LEMON')).toBe('LXFOPVEFRNHR');
    expect(vigenere('LXFOPVEFRNHR', 'lemon', true)).toBe('ATTACKATDAWN');
    expect(vigenere('attack at dawn!', 'Lemon')).toBe('lxfopv ef rnhr!');
    expect(vigenere('abc', '123')).toBeNull();
  });
  it('Atbash is its own inverse', () => {
    expect(atbash('Hello')).toBe('Svool');
    expect(atbash(atbash('Teks 1!'))).toBe('Teks 1!');
  });
  it('lists all 25 ways to read a Caesar text', () => {
    const all = caesarAll('Khoor');
    expect(all).toHaveLength(25);
    expect(all.find(x => x.shift === 3)!.text).toBe('Hello');
  });
});
