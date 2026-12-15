/**
 * The terminal widget of the Linux Terminal, drawn by xterm.js or by ghostty-web
 * (Ghostty's emulator compiled to WebAssembly, with an xterm.js-style API). Both are
 * loaded on demand, so a page only downloads the one it uses.
 */
import type { TerminalRenderer } from '@/tools/dev/linux-terminal.lib';

interface Disposable { dispose(): void }

/** The part of the xterm.js API that both renderers have and the island uses. */
export interface TerminalLike {
  readonly cols: number;
  readonly rows: number;
  textarea?: HTMLTextAreaElement;
  onData(cb: (data: string) => void): Disposable;
  onResize(cb: (size: { cols: number; rows: number }) => void): Disposable;
  write(data: string | Uint8Array): void;
  reset(): void;
  focus(): void;
  dispose(): void;
  buffer: { active: { length: number; getLine(y: number): { translateToString(trimRight?: boolean): string } | undefined } };
}

export interface TerminalView {
  term: TerminalLike;
  renderer: TerminalRenderer;
  /** The visible text plus scrollback, one line per row (tests and copy-all). */
  text(): string;
  dispose(): void;
}

const OPTIONS = {
  cursorBlink: true,
  fontSize: 14,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  theme: { background: '#000000', foreground: '#e5e5e5' },
};

/**
 * Opens a terminal in `host`, fitted to it and refitted when it resizes. Returns null,
 * having opened nothing, when `stale()` turns true while the renderer loads.
 */
export async function createTerminalView(renderer: TerminalRenderer, host: HTMLElement, label: string, stale: () => boolean = () => false): Promise<TerminalView | null> {
  let term: TerminalLike & { open(el: HTMLElement): void };
  let fit: { fit(): void };
  if (renderer === 'ghostty') {
    const g = await import('ghostty-web');
    if (stale()) return null;
    await g.init();
    if (stale()) return null;
    const t = new g.Terminal(OPTIONS);
    const f = new g.FitAddon();
    t.loadAddon(f);
    term = t as unknown as typeof term;
    fit = f;
  } else {
    const [{ Terminal }, { FitAddon }] = await Promise.all([
      import('@xterm/xterm'),
      import('@xterm/addon-fit'),
      import('@xterm/xterm/css/xterm.css'),
    ]);
    if (stale()) return null;
    const t = new Terminal(OPTIONS);
    const f = new FitAddon();
    t.loadAddon(f);
    term = t as unknown as typeof term;
    fit = f;
  }
  term.open(host);
  host.dataset.renderer = renderer;
  term.textarea?.setAttribute('aria-label', label);
  try { fit.fit(); } catch { /* hidden */ }
  const ro = new ResizeObserver(() => { try { fit.fit(); } catch { /* hidden */ } });
  ro.observe(host);
  return {
    term,
    renderer,
    text: () => {
      const b = term.buffer.active;
      const out: string[] = [];
      for (let y = 0; y < b.length; y++) out.push(b.getLine(y)?.translateToString(true) ?? '');
      return out.join('\n');
    },
    dispose: () => {
      ro.disconnect();
      term.dispose();
      host.replaceChildren();
      delete host.dataset.renderer;
    },
  };
}
