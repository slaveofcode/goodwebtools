import { describe, it, expect } from 'vitest';
import { ADB_ACTIONS, REBOOTS, adbCommand, adbCopy, deviceHint, isApkFile } from './adb.lib';

describe('adbCommand', () => {
  it('maps the quick actions to adb / fastboot argv', () => {
    expect(adbCommand('devices')).toEqual({ cmd: 'adb', args: ['devices'] });
    expect(adbCommand('model')).toEqual({ cmd: 'adb', args: ['shell', 'getprop', 'ro.product.model'] });
    expect(adbCommand('bootloader')).toEqual({ cmd: 'adb', args: ['reboot', 'bootloader'] });
    expect(adbCommand('fastboot-devices')).toEqual({ cmd: 'fastboot', args: ['devices'] });
    expect(adbCommand('fastboot-reboot')).toEqual({ cmd: 'fastboot', args: ['reboot'] });
    expect(adbCommand('install', 'app.apk')).toEqual({ cmd: 'adb', args: ['install', 'app.apk'] });
  });
  it('rejects install names that are missing or could be read as options', () => {
    for (const n of [undefined, '', '-r', 'a b.apk', 'a;b.apk', '../x.apk']) expect(() => adbCommand('install', n)).toThrow('Bad file name');
  });
  it('rejects an unknown action', () => {
    expect(() => adbCommand('shell' as never)).toThrow('Unknown action');
  });
  it('knows which actions reboot the phone', () => {
    expect([...REBOOTS].sort()).toEqual(['bootloader', 'fastboot-reboot']);
    expect(ADB_ACTIONS).toHaveLength(6);
  });
});

describe('isApkFile', () => {
  it('accepts .apk case-insensitively only', () => {
    expect(isApkFile('a.apk')).toBe(true);
    expect(isApkFile('A.APK')).toBe(true);
    expect(isApkFile('a.aab')).toBe(false);
    expect(isApkFile('a.apk.txt')).toBe(false);
  });
});

describe('deviceHint', () => {
  it('flags an empty list, an unauthorized phone, and passes a good one', () => {
    expect(deviceHint('List of devices attached\n\n')).toBe('none');
    expect(deviceHint('* daemon started successfully\nList of devices attached\n')).toBe('none');
    expect(deviceHint('List of devices attached\nABC123\tunauthorized\n')).toBe('unauthorized');
    expect(deviceHint('List of devices attached\nABC123\tdevice\n')).toBeNull();
  });
});

describe('adbCopy', () => {
  it('has EN and ID with the same keys and no "alat"', () => {
    expect(Object.keys(adbCopy.id).sort()).toEqual(Object.keys(adbCopy.en).sort());
    expect(Object.keys(adbCopy.id.labels).sort()).toEqual(Object.keys(adbCopy.en.labels).sort());
    expect(JSON.stringify(adbCopy.id)).not.toMatch(/\balat\b/i);
  });
});
