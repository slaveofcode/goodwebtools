import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

// A boot the test resolves by hand, so the island can be unmounted mid-start.
let resolveEngine: (e: unknown) => void = () => {};
const getEngine = vi.fn(() => new Promise(r => { resolveEngine = r; }));
vi.mock('@/services/unkernel/engine', () => ({
  getEngine: () => getEngine(),
}));
// The support probe sees this test's runtime (no JSPI): report a capable browser.
vi.mock('@/services/unkernel/engine.lib', async (orig) => ({
  ...(await orig<typeof import('@/services/unkernel/engine.lib')>()),
  quickSupport: () => ({ ok: true }),
}));
vi.mock('@/services/unkernel/image', () => ({ FIRST_USE_MB: {} }));

const opened = vi.fn();
vi.mock('@xterm/xterm', () => ({
  Terminal: class {
    cols = 80; rows = 24; textarea = null;
    loadAddon() {}
    open(el: HTMLElement) { opened(el); }
    onData() { return { dispose() {} }; }
    onResize() { return { dispose() {} }; }
    write() {} focus() {} reset() {} dispose() {}
  },
}));
vi.mock('@xterm/addon-fit', () => ({ FitAddon: class { fit() {} } }));
vi.mock('@xterm/xterm/css/xterm.css', () => ({}));

import LinuxTerminal from './LinuxTerminal';

const fakeEngine = () => ({
  stop: vi.fn(() => Promise.resolve()),
  spawnShell: vi.fn(() => ({ output: new ReadableStream(), write: async () => {}, resize: () => {}, close: async () => {} })),
});

const flush = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); await new Promise(r => setTimeout(r, 0)); });

describe('LinuxTerminal start sequencing', () => {
  beforeEach(() => {
    getEngine.mockClear();
    opened.mockClear();
    globalThis.ResizeObserver ??= class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver;
  });

  it('stops an engine whose boot finishes after the island unmounted', async () => {
    const { unmount } = render(<LinuxTerminal lang="en" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Start Linux' }));
    // The terminal module loads on demand first, so wait for the boot to begin.
    await vi.waitFor(() => expect(getEngine).toHaveBeenCalledTimes(1));
    unmount();
    const engine = fakeEngine();
    await act(async () => { resolveEngine(engine); });
    await flush();
    expect(engine.stop).toHaveBeenCalledTimes(1);
    expect(engine.spawnShell).not.toHaveBeenCalled();
  });

  it('keeps the engine running when the boot is current', async () => {
    render(<LinuxTerminal lang="en" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Start Linux' }));
    await vi.waitFor(() => expect(getEngine).toHaveBeenCalledTimes(1));
    const engine = fakeEngine();
    await act(async () => { resolveEngine(engine); });
    await flush();
    expect(engine.spawnShell).toHaveBeenCalledTimes(1);
    expect(engine.stop).not.toHaveBeenCalled();
  });

  it('creates no terminal and boots nothing when unmounted while xterm loads', async () => {
    const { unmount } = render(<LinuxTerminal lang="en" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Start Linux' }));
    unmount();
    await flush();
    expect(opened).not.toHaveBeenCalled();
    expect(getEngine).not.toHaveBeenCalled();
  });
});
