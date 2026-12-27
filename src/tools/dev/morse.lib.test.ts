import { describe, it, expect } from 'vitest';
import { encodeMorse, decodeMorse, morseTimeline, morseDuration, renderMorse, looksLikeMorse, MORSE } from './morse.lib';

describe('encodeMorse', () => {
  it('writes letters, digits and word gaps', () => {
    expect(encodeMorse('SOS').morse).toBe('... --- ...');
    expect(encodeMorse('Halo  dunia').morse).toBe('.... .- .-.. --- / -.. ..- -. .. .-');
    expect(encodeMorse('2027').morse).toBe('..--- ----- ..--- --...');
    expect(encodeMorse('a@b.id').morse).toBe('.- .--.-. -... .-.-.- .. -..');
  });
  it('keeps line breaks and folds accents', () => {
    expect(encodeMorse('a\nb').morse).toBe('.-\n-...');
    expect(encodeMorse('ñ ü').morse).toBe('-. / ..-');
    expect(encodeMorse('é').morse).toBe('..-..'); // the one accented letter in the ITU table
  });
  it('names what it cannot write, once each', () => {
    expect(encodeMorse('a#b#😀')).toEqual({ morse: '.- -...', skipped: ['#', '😀'] });
    expect(encodeMorse('')).toEqual({ morse: '', skipped: [] });
  });
});

describe('decodeMorse', () => {
  it('reads dots and dashes in the shapes people paste', () => {
    expect(decodeMorse('... --- ...').text).toBe('SOS');
    expect(decodeMorse('••• −−− ···').text).toBe('SOS');
    expect(decodeMorse('... ___ ... | — .').text).toBe('SOS TE');
    expect(decodeMorse('.... ..   - .... .').text).toBe('HI THE'); // three spaces is a word gap
    expect(decodeMorse('.-\n-...').text).toBe('A\nB');
  });
  it('… typed by a phone is three dots, not one', () => {
    expect(decodeMorse('… --- …').text).toBe('SOS');
  });
  it('marks unknown groups', () => {
    const r = decodeMorse('... ........- x');
    expect(r.text).toBe('S\uFFFD\uFFFD');
    expect(r.unknown).toEqual(['........-', 'x']);
  });
  it('round-trips every sign in the table', () => {
    for (const ch of Object.keys(MORSE)) expect(decodeMorse(encodeMorse(ch).morse).text, ch).toBe(ch);
  });
  it('has no two signs with the same code', () => {
    expect(new Set(Object.values(MORSE)).size).toBe(Object.keys(MORSE).length);
  });
});

describe('looksLikeMorse', () => {
  it('tells code from text', () => {
    expect(looksLikeMorse('... --- ...')).toBe(true);
    expect(looksLikeMorse('hello.')).toBe(false);
    expect(looksLikeMorse('  ')).toBe(false);
  });
});

describe('timing', () => {
  it('PARIS with its word gap is 50 units: at 20 wpm one minute holds 20', () => {
    // 43 units on air + 7 units of word gap; a unit is 60 ms at 20 wpm.
    expect(morseDuration(morseTimeline('.--. .- .-. .. ...', { wpm: 20 }))).toBeCloseTo(43 * 60, 6);
    const twice = morseDuration(morseTimeline('.--. .- .-. .. ... / .--. .- .-. .. ...', { wpm: 20 }));
    expect(twice).toBeCloseTo((43 + 7 + 43) * 60, 6);
  });
  it('dash is three dots', () => {
    expect(morseTimeline('.-', { wpm: 12 })).toEqual([
      { on: true, ms: 100 }, { on: false, ms: 100 }, { on: true, ms: 300 },
    ]);
  });
  it('Farnsworth spacing keeps the letters fast and stretches the gaps to the overall speed', () => {
    const one = morseTimeline('.--. .- .-. .. ... / .', { wpm: 18, spacingWpm: 5 });
    // PARIS + word gap at 5 wpm overall takes 12 s; the extra dot afterwards is 1200/18 ms.
    expect(morseDuration(one)).toBeCloseTo(12000 + 1200 / 18, 3);
    expect(one[0].ms).toBeCloseTo(1200 / 18, 6);
  });
  it('spacing faster than the letters is ignored, nothing gives an empty list', () => {
    expect(morseTimeline('. .', { wpm: 10, spacingWpm: 30 })).toEqual(morseTimeline('. .', { wpm: 10 }));
    expect(morseTimeline('', { wpm: 10 })).toEqual([]);
  });
});

describe('renderMorse', () => {
  it('has sound only while the key is down', () => {
    const tl = morseTimeline('. .', { wpm: 12 }); // 100 on, 300 off, 100 on
    const s = renderMorse(tl, { hz: 600, sampleRate: 8000 });
    expect(s.length).toBe(4000);
    const peak = (a: number, b: number) => Math.max(...Array.from(s.slice(a, b), Math.abs));
    expect(peak(100, 700)).toBeGreaterThan(0.6);
    expect(peak(810, 3190)).toBe(0);
    expect(peak(3300, 3900)).toBeGreaterThan(0.6);
    expect(Math.max(...Array.from(s, Math.abs))).toBeLessThanOrEqual(0.8 + 1e-6);
  });
});
