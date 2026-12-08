import { describe, it, expect, vi } from 'vitest';
import { reloadForIsolation, ISO_RELOAD_KEY, CLIENT_NAV_FLAG } from './isolation-reload';

function fakeWin(over: Partial<{ iso: boolean; stored: string | null; throws: boolean; clientNav: boolean }> = {}) {
  const store: Record<string, string> = over.stored ? { [ISO_RELOAD_KEY]: over.stored } : {};
  const replace = vi.fn();
  const win = {
    crossOriginIsolated: over.iso ?? false,
    location: { pathname: '/tools/x/', href: 'https://h/tools/x/', replace },
    [CLIENT_NAV_FLAG]: over.clientNav ?? true,
    sessionStorage: {
      getItem: (k: string) => { if (over.throws) throw new Error('blocked'); return store[k] ?? null; },
      setItem: (k: string, v: string) => { if (over.throws) throw new Error('blocked'); store[k] = v; },
      removeItem: (k: string) => { if (over.throws) throw new Error('blocked'); delete store[k]; },
    },
  };
  return { win: win as typeof win & Parameters<typeof reloadForIsolation>[1], replace, store };
}

describe('reloadForIsolation', () => {
  it('reloads once for a non-isolated tool reached through the client router', () => {
    const { win, replace, store } = fakeWin();
    expect(reloadForIsolation(true, win)).toBe(true);
    expect(replace).toHaveBeenCalledWith('https://h/tools/x/');
    expect(store[ISO_RELOAD_KEY]).toBe('/tools/x/');
    expect(reloadForIsolation(true, win)).toBe(false);
    expect(replace).toHaveBeenCalledTimes(1);
  });
  it('does nothing when already isolated or not needed', () => {
    const a = fakeWin({ iso: true });
    expect(reloadForIsolation(true, a.win)).toBe(false);
    const b = fakeWin();
    expect(reloadForIsolation(false, b.win)).toBe(false);
    expect(a.replace).not.toHaveBeenCalled();
    expect(b.replace).not.toHaveBeenCalled();
  });
  it('does not reload when sessionStorage throws', () => {
    const { win, replace } = fakeWin({ throws: true });
    expect(reloadForIsolation(true, win)).toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });
  it('does not reload a hard load the browser did not isolate', () => {
    const { win, replace, store } = fakeWin({ clientNav: false });
    expect(reloadForIsolation(true, win)).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    expect(store[ISO_RELOAD_KEY]).toBeUndefined();
  });
  it('clears the key once isolated, so a later client-router visit reloads again', () => {
    const { win, replace, store } = fakeWin({ stored: '/tools/x/', iso: true });
    expect(reloadForIsolation(true, win)).toBe(false);
    expect(store[ISO_RELOAD_KEY]).toBeUndefined();
    win.crossOriginIsolated = false; // a later client-router visit, in a document without the headers
    expect(reloadForIsolation(true, win)).toBe(true);
    expect(replace).toHaveBeenCalledTimes(1);
  });
});
