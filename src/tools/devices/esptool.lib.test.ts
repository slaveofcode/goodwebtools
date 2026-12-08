import { describe, it, expect } from 'vitest';
import { esptoolArgs, isFlashOffset, renderLog, chipFromLog, espCopy, ESP_BAUDS } from './esptool.lib';

describe('esptoolArgs', () => {
  it('chip-id: global options, then the subcommand', () => {
    expect(esptoolArgs('chip-id', { baud: 115200 })).toEqual(['--port', '/dev/ttyACM0', '--baud', '115200', 'chip-id']);
  });
  it('erase uses erase-flash', () => {
    expect(esptoolArgs('erase', { baud: 460800 })).toEqual(['--port', '/dev/ttyACM0', '--baud', '460800', 'erase-flash']);
  });
  it('flash: write-flash then offset/name pairs in order', () => {
    const args = esptoolArgs('flash', { baud: 921600, images: [{ offset: '0x1000', name: 'boot.bin' }, { offset: '0X10000', name: 'app.bin' }] });
    expect(args).toEqual(['--port', '/dev/ttyACM0', '--baud', '921600', 'write-flash', '0x1000', 'boot.bin', '0X10000', 'app.bin']);
  });
  it('rejects a bad offset', () => {
    for (const offset of ['4096', '0x', '0xZZ', '', '1000', '0x10 00', '-0x10'])
      expect(() => esptoolArgs('flash', { baud: 115200, images: [{ offset, name: 'a.bin' }] })).toThrow('Bad flash offset');
  });
  it('flash needs at least one image', () => {
    expect(() => esptoolArgs('flash', { baud: 115200 })).toThrow('No firmware');
    expect(() => esptoolArgs('flash', { baud: 115200, images: [] })).toThrow('No firmware');
  });
  it('rejects a bad baud rate and an option-like file name', () => {
    expect(() => esptoolArgs('chip-id', { baud: 0 })).toThrow('Bad baud rate');
    expect(() => esptoolArgs('chip-id', { baud: 1.5 })).toThrow('Bad baud rate');
    expect(() => esptoolArgs('flash', { baud: 115200, images: [{ offset: '0x0', name: '--help' }] })).toThrow('Bad file name');
  });
});

describe('isFlashOffset', () => {
  it('accepts hex with 0x prefix only', () => {
    expect(isFlashOffset('0x0')).toBe(true);
    expect(isFlashOffset(' 0x1aF000 ')).toBe(true);
    expect(isFlashOffset('1000')).toBe(false);
  });
});

describe('renderLog', () => {
  it('keeps only the last carriage-return segment of each line (progress bars)', () => {
    expect(renderLog('Writing 10%\rWriting 50%\rWriting 100%\nDone\n')).toBe('Writing 100%\nDone\n');
  });
  it('does not blank a CRLF line', () => {
    expect(renderLog('a\r\nb\r\n')).toBe('a\nb\n');
  });
});

describe('chipFromLog', () => {
  it('reads esptool 5 and 4 output', () => {
    expect(chipFromLog('Connected to ESP32 on /dev/ttyACM0:\nChip type:          ESP32-D0WD-V3 (revision v3.1)\n')).toBe('ESP32-D0WD-V3 (revision v3.1)');
    expect(chipFromLog('Chip is ESP32-D0WD\n')).toBe('ESP32-D0WD');
  });
  it('is null when absent', () => { expect(chipFromLog('nothing')).toBeNull(); });
});

describe('copy', () => {
  it('has the same keys in EN and ID and never says "alat"', () => {
    expect(Object.keys(espCopy.id).sort()).toEqual(Object.keys(espCopy.en).sort());
    expect(JSON.stringify(espCopy.id, (_k, v) => (typeof v === 'function' ? v(1, 'x') : v))).not.toMatch(/\balat\b/i);
    expect(ESP_BAUDS).toContain(115200);
  });
});
