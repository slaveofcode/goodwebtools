import { describe, it, expect } from 'vitest';
import { trustedPageOrigin, cleanInput, buttonsFor } from './remote-guard.js';

describe('trustedPageOrigin', () => {
  it('accepts GoodWebTools itself', () => {
    expect(trustedPageOrigin('https://goodwebtools.com', false)).toBe(true);
    expect(trustedPageOrigin('https://www.goodwebtools.com', false)).toBe(true);
  });
  it('rejects look-alikes and preview hosts anyone can register', () => {
    expect(trustedPageOrigin('https://evil.workers.dev', false)).toBe(false);
    expect(trustedPageOrigin('https://goodwebtools.com.evil.io', false)).toBe(false);
    expect(trustedPageOrigin('http://goodwebtools.com', false)).toBe(false);
    expect(trustedPageOrigin('https://x.goodwebtools.com', false)).toBe(false);
    expect(trustedPageOrigin(undefined, false)).toBe(false);
  });
  it('accepts localhost only in an unpacked (development) build', () => {
    expect(trustedPageOrigin('http://localhost:4321', false)).toBe(false);
    expect(trustedPageOrigin('http://localhost:4321', true)).toBe(true);
    expect(trustedPageOrigin('http://127.0.0.1:4321', true)).toBe(true);
    expect(trustedPageOrigin('http://localhost.evil.io', true)).toBe(false);
  });
});

describe('cleanInput', () => {
  it('passes well-formed input through', () => {
    expect(cleanInput({ t: 'down', x: 0.5, y: 0.25, b: 2 })).toEqual({ t: 'down', x: 0.5, y: 0.25, b: 2 });
    expect(cleanInput({ t: 'move', x: 1, y: 0 })).toEqual({ t: 'move', x: 1, y: 0 });
    expect(cleanInput({ t: 'wheel', x: 0, y: 0, dx: 5, dy: -99999 })).toEqual({ t: 'wheel', x: 0, y: 0, dx: 5, dy: -2000 });
    expect(cleanInput({ t: 'key', key: 'a', code: 'KeyA', ctrl: true })).toEqual({ t: 'key', key: 'a', code: 'KeyA', shift: false, ctrl: true, alt: false, meta: false });
    expect(cleanInput({ t: 'text', text: 'hi' })).toEqual({ t: 'text', text: 'hi' });
  });
  it('rejects anything malformed', () => {
    expect(cleanInput({ t: 'down', x: NaN, y: 0, b: 0 })).toBeNull();
    expect(cleanInput({ t: 'down', x: 0.5, y: 2, b: 0 })).toBeNull();
    expect(cleanInput({ t: 'down', x: 0.5, y: 0.5, b: 3 })).toBeNull();
    expect(cleanInput({ t: 'key', key: { toString: 1 }, code: 'KeyA' })).toBeNull();
    expect(cleanInput({ t: 'key', key: 'x'.repeat(33), code: 'KeyA' })).toBeNull();
    expect(cleanInput({ t: 'text', text: 'x'.repeat(501) })).toBeNull();
    expect(cleanInput({ t: 'eval' })).toBeNull();
    expect(cleanInput(null)).toBeNull();
  });
});

describe('buttonsFor', () => {
  it('uses the DOM bit for each button (right = 2, middle = 4)', () => {
    expect(buttonsFor(0)).toBe(1);
    expect(buttonsFor(1)).toBe(4);
    expect(buttonsFor(2)).toBe(2);
  });
});
