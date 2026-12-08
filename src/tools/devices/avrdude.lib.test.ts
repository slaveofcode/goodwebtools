import { describe, it, expect } from 'vitest';
import { BOARDS, BOARD_IDS, avrdudeArgs, isHexFile, avrdudeCopy } from './avrdude.lib';

describe('BOARDS', () => {
  it('has the five boards with the documented parts, programmers and bauds', () => {
    expect(BOARDS.uno).toEqual({ part: 'atmega328p', programmer: 'arduino', baud: 115200 });
    expect(BOARDS.nano).toEqual({ part: 'atmega328p', programmer: 'arduino', baud: 115200 });
    expect(BOARDS['nano-old']).toEqual({ part: 'atmega328p', programmer: 'arduino', baud: 57600 });
    expect(BOARDS.mega).toEqual({ part: 'atmega2560', programmer: 'wiring', baud: 115200 });
    expect(BOARDS.leonardo).toEqual({ part: 'atmega32u4', programmer: 'avr109', baud: 57600 });
    expect(BOARD_IDS).toEqual(['uno', 'nano', 'nano-old', 'mega', 'leonardo']);
  });
});

describe('avrdudeArgs', () => {
  it('builds the argv with a string baud', () => {
    expect(avrdudeArgs('uno', 'blink.hex')).toEqual(['-p', 'atmega328p', '-c', 'arduino', '-P', '/dev/ttyACM0', '-b', '115200', '-D', '-U', 'flash:w:blink.hex:i']);
  });
  it('mega uses the wiring programmer', () => {
    const a = avrdudeArgs('mega', 'x.hex');
    expect(a.slice(0, 4)).toEqual(['-p', 'atmega2560', '-c', 'wiring']);
  });
  it('rejects names that could break the -U memop or look like options', () => {
    for (const n of ['a:b.hex', '-x.hex', '', 'a b.hex', 'a,b.hex'])
      expect(() => avrdudeArgs('uno', n)).toThrow('Bad file name');
  });
  it('rejects an unknown board', () => {
    expect(() => avrdudeArgs('zero' as never, 'a.hex')).toThrow('Unknown board');
  });
});

describe('isHexFile', () => {
  it('accepts .hex case-insensitively only', () => {
    expect(isHexFile('a.hex')).toBe(true);
    expect(isHexFile('A.HEX')).toBe(true);
    expect(isHexFile('a.bin')).toBe(false);
    expect(isHexFile('a.hex.txt')).toBe(false);
  });
});

describe('avrdudeCopy', () => {
  it('has EN and ID with the same keys and no "alat"', () => {
    expect(Object.keys(avrdudeCopy.id).sort()).toEqual(Object.keys(avrdudeCopy.en).sort());
    expect(JSON.stringify(avrdudeCopy.id)).not.toMatch(/\balat\b/i);
  });
});
