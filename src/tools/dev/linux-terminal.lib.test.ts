import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROGRAMS, TERMINAL_COPY, bootPercent } from './linux-terminal.lib';

describe('linux-terminal program list', () => {
  const packages = readFileSync('scripts/unkernel/packages.txt', 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  it('only names Alpine packages the image installs', () => {
    for (const p of PROGRAMS) if (p.pkg) expect(packages).toContain(p.pkg);
  });
});

describe('linux-terminal copy', () => {
  it('states the no-internet notice verbatim in English', () => {
    expect(TERMINAL_COPY.en.noInternet).toBe('No internet inside the terminal; the programs listed below are installed.');
  });
  it('never uses "alat" in Indonesian', () => {
    const text = JSON.stringify(TERMINAL_COPY.id) + TERMINAL_COPY.id.uploaded('x') + TERMINAL_COPY.id.failed('x') + TERMINAL_COPY.id.downloadOne('x');
    expect(text).not.toMatch(/\balat\b/i);
  });
});

describe('bootPercent', () => {
  it('is null without a total and capped at 100', () => {
    expect(bootPercent({ loaded: 5 })).toBeNull();
    expect(bootPercent({ loaded: 50, total: 200 })).toBe(25);
    expect(bootPercent({ loaded: 300, total: 200 })).toBe(100);
  });
});
