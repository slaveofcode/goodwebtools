import { describe, it, expect } from 'vitest';
import { HIGH, KEY_MAP, LOW, NoteLog, clampBase, isBlack, keyMidi, keyboardKeys, midiHz, noteName, songSeconds } from './piano.lib';

describe('notes', () => {
  it('tunes to A4 = 440 Hz, equal temperament', () => {
    expect(midiHz(69)).toBe(440); expect(midiHz(57)).toBe(220);
    expect(midiHz(60)).toBeCloseTo(261.6256, 3); expect(midiHz(LOW)).toBeCloseTo(27.5, 6); expect(midiHz(HIGH)).toBeCloseTo(4186.009, 2);
  });
  it('names them in letters and in solfège', () => {
    expect([60, 61, 69, 21, 108].map(m => noteName(m, 'letters'))).toEqual(['C4', 'C♯4', 'A4', 'A0', 'C8']);
    expect([60, 62, 64, 65, 67, 69, 71].map(m => noteName(m, 'solfege'))).toEqual(['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si']);
    expect(noteName(66, 'solfege')).toBe('Fa♯');
  });
  it('knows the black keys', () => expect([60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71].map(isBlack)).toEqual([false, true, false, true, false, false, true, false, true, false, true, false]));
});

describe('keyboardKeys', () => {
  it('lays out seven white keys an octave plus a closing C, black keys across the gaps', () => {
    const k = keyboardKeys(4, 1);
    expect(k.filter(x => !x.black)).toHaveLength(8);
    expect(k.filter(x => x.black)).toHaveLength(5);
    expect(k[0]).toMatchObject({ midi: 60, left: 0, width: 12.5 });
    const c = k.find(x => x.midi === 61)!;
    expect(c.left + c.width / 2).toBeCloseTo(12.5, 6);
    expect(k.every(x => x.left >= 0 && x.left + x.width <= 100.0001)).toBe(true);
  });
  it('never leaves the 88 keys', () => {
    expect(keyboardKeys(7, 3).at(-1)!.midi).toBeLessThanOrEqual(HIGH);
    expect(clampBase(9, 1)).toBe(7); expect(clampBase(0, 1)).toBe(1); expect(clampBase(7, 3)).toBe(5);
  });
});

it('maps two rows of the computer keyboard to two octaves', () => {
  expect(keyMidi('KeyZ', 4)).toBe(60); expect(keyMidi('KeyS', 4)).toBe(61); expect(keyMidi('KeyM', 4)).toBe(71);
  expect(keyMidi('KeyQ', 4)).toBe(72); expect(keyMidi('KeyP', 4)).toBe(88);
  expect(keyMidi('Enter', 4)).toBeNull(); expect(keyMidi('KeyP', 7)).toBeNull();
  expect(new Set(Object.values(KEY_MAP)).size).toBe(29);
});

describe('NoteLog', () => {
  it('starts the song at the first note and keeps chords and lengths', () => {
    const log = new NoteLog();
    log.on(60, 5); log.on(64, 5); log.off(60, 5.5); log.off(64, 6); log.on(67, 7); log.off(67, 7.25);
    expect(log.finish(9)).toEqual([{ midi: 60, at: 0, dur: 0.5 }, { midi: 64, at: 0, dur: 1 }, { midi: 67, at: 2, dur: 0.25 }]);
  });
  it('closes held and repeated notes, and ignores stray releases', () => {
    const log = new NoteLog();
    log.off(60, 0); log.on(60, 1); log.on(60, 2); 
    expect(log.finish(4)).toEqual([{ midi: 60, at: 0, dur: 1 }, { midi: 60, at: 1, dur: 2 }]);
    expect(new NoteLog().finish(3)).toEqual([]);
  });
  it('songSeconds is the end of the last sounding note', () => {
    expect(songSeconds([{ midi: 60, at: 0, dur: 5 }, { midi: 62, at: 1, dur: 1 }])).toBe(5);
    expect(songSeconds([])).toBe(0);
  });
});
