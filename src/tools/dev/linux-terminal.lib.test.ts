import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROGRAMS, TERMINAL_COPY, bootPercent, needsOfflineHint, needsBlockedHint, NETWORKS, DEFAULT_NETWORK, networkProfile, storedNetwork, PACKAGE_SOURCES, RENDERERS, storedRenderer } from './linux-terminal.lib';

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

describe('needsOfflineHint', () => {
  it('spots apk and the curl stand-in failing for lack of internet', () => {
    expect(needsOfflineHint('WARNING: updating and opening https://dl-cdn.alpinelinux.org/x: DNS: transient error (try again later)')).toBe(true);
    expect(needsOfflineHint('ERROR: unable to select packages:\r\n  curl (no such package):')).toBe(true);
    expect(needsOfflineHint('curl: no -L needs the real curl, and apk add curl failed')).toBe(true);
    expect(needsOfflineHint('wget: bad address \'example.com\'')).toBe(true);
  });
  it('ignores ordinary output', () => {
    expect(needsOfflineHint('/mnt/io # ls\r\ntest.txt')).toBe(false);
  });
});

describe('offline copy', () => {
  it('has a start banner and a hint in both languages', () => {
    for (const lang of ['en', 'id'] as const) {
      expect(TERMINAL_COPY[lang].net.off.banner).toMatch(/apk/);
      expect(TERMINAL_COPY[lang].offlineHint).toMatch(/apk/);
    }
  });
});

describe('terminal network', () => {
  it('offers Off, Package sources and Open web, with Package sources the default', () => {
    expect(NETWORKS).toEqual(['off', 'packages', 'web']);
    expect(DEFAULT_NETWORK).toBe('packages');
    expect(networkProfile('off')).toBe('default');
    expect(networkProfile('packages')).toBe('net-pkg');
    expect(networkProfile('web')).toBe('net-web');
  });
  it('remembers Off and Package sources, never Open web', () => {
    expect(storedNetwork('off')).toBe('off');
    expect(storedNetwork('packages')).toBe('packages');
    expect(storedNetwork('web')).toBe('packages');
    expect(storedNetwork(null)).toBe('packages');
    expect(storedNetwork('junk')).toBe('packages');
  });
  it('package sources are commands for apk, pip and npm', () => {
    const cmds = PACKAGE_SOURCES.map(s => s.command).join('\n');
    expect(cmds).toMatch(/@edge https:\/\/dl-cdn\.alpinelinux\.org\/alpine\/edge\/main/);
    expect(cmds).toMatch(/@testing https:\/\/dl-cdn\.alpinelinux\.org\/alpine\/edge\/testing/);
    expect(cmds).toMatch(/apk add py3-pip/);
    expect(cmds).toMatch(/npm config set registry http:\/\/registry\.npmjs\.org\.pkg\.gwt\//);
    for (const s of PACKAGE_SOURCES) expect(s.command).not.toMatch(/\n/);
  });
  it('has copy for each network in both languages, without "alat"', () => {
    for (const lang of ['en', 'id'] as const) {
      const c = TERMINAL_COPY[lang];
      for (const n of NETWORKS) {
        expect(c.net[n].label).toBeTruthy();
        expect(c.net[n].notice).toBeTruthy();
        expect(c.net[n].banner).toBeTruthy();
      }
      for (const s of PACKAGE_SOURCES) expect(c.source[s.id]).toBeTruthy();
      expect(JSON.stringify(c)).not.toMatch(/\balat\b/i);
    }
    expect(TERMINAL_COPY.en.net.off.notice).toBe(TERMINAL_COPY.en.noInternet);
  });
  it('the blocked-host hint fires on a reset from the package relay only', () => {
    expect(needsBlockedHint('curl: (56) Recv failure: Connection reset by peer')).toBe(true);
    expect(needsBlockedHint('wget: error getting response: Connection reset by peer')).toBe(true);
    expect(needsBlockedHint('fetch https://dl-cdn.alpinelinux.org/alpine/v3.24/main OK')).toBe(false);
  });
});

describe('terminal renderer', () => {
  it('offers the standard renderer (default, remembered) and Ghostty', () => {
    expect(RENDERERS).toEqual(['xterm', 'ghostty']);
    expect(storedRenderer(null)).toBe('xterm');
    expect(storedRenderer('ghostty')).toBe('ghostty');
    expect(storedRenderer('junk')).toBe('xterm');
  });
  it('has renderer copy in both languages', () => {
    for (const lang of ['en', 'id'] as const) {
      const c = TERMINAL_COPY[lang];
      expect(c.renderer).toBeTruthy();
      for (const r of RENDERERS) expect(c.rendererName[r]).toBeTruthy();
      expect(c.rendererHelp).toMatch(/Ghostty/);
    }
    expect(TERMINAL_COPY.en.rendererName.ghostty).toBe('Ghostty (beta)');
  });
});

describe('open web hint', () => {
  it('explains, in both languages, that sites on Cloudflare cannot be reached', () => {
    expect(TERMINAL_COPY.en.webBlockedHint).toMatch(/Cloudflare/);
    expect(TERMINAL_COPY.id.webBlockedHint).toMatch(/Cloudflare/);
    expect(TERMINAL_COPY.id.webBlockedHint).not.toMatch(/\balat\b/i);
  });
});
