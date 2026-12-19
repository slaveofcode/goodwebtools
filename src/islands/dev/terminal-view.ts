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

interface GhosttyInput { input(data: string, wasUserInput?: boolean): void; textarea?: HTMLTextAreaElement }

/** What a phone keyboard's beforeinput means as terminal input (null: not ours to send). */
export function phoneInputData(inputType: string, data: string | null): string | null {
  switch (inputType) {
    case 'insertText':
    case 'insertReplacementText':
      return data || null;
    case 'insertLineBreak':
    case 'insertParagraph':
      return '\r';
    case 'deleteContentBackward':
    case 'deleteWordBackward':
      return '\x7f';
    default:
      return null; // compositions are sent by ghostty-web when they end
  }
}

/**
 * ghostty-web reads typing from key events only: it skips keydown with keyCode 229 and
 * cancels beforeinput. Phone keyboards (Android Gboard and others) send exactly that —
 * keyCode 229, then the text in beforeinput — so nothing was typed. Send that text here.
 * Key presses ghostty-web handles itself cancel their keydown, so no beforeinput follows
 * and nothing is sent twice.
 */
function phoneKeyboardInput(host: HTMLElement, term: GhosttyInput): () => void {
  let keyHandled = false;
  const onKeyDown = (e: KeyboardEvent) => { keyHandled = !(e.keyCode === 229 || e.key === 'Unidentified' || e.isComposing); };
  const onBeforeInput = (e: InputEvent) => {
    const handled = keyHandled;
    keyHandled = false;
    if (handled || e.isComposing) return;
    const text = phoneInputData(e.inputType, e.data);
    if (text === null) return;
    e.preventDefault();
    term.input(text, true);
  };
  // After a composition is sent, empty the hidden field so the keyboard starts afresh.
  const onCompositionEnd = () => setTimeout(() => { if (term.textarea) term.textarea.value = ''; }, 0);
  host.addEventListener('keydown', onKeyDown, true);
  host.addEventListener('beforeinput', onBeforeInput, true);
  host.addEventListener('compositionend', onCompositionEnd, true);
  return () => {
    host.removeEventListener('keydown', onKeyDown, true);
    host.removeEventListener('beforeinput', onBeforeInput, true);
    host.removeEventListener('compositionend', onCompositionEnd, true);
  };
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
  const stopPhoneInput = renderer === 'ghostty' ? phoneKeyboardInput(host, term as unknown as GhosttyInput) : () => {};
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
      stopPhoneInput();
      ro.disconnect();
      term.dispose();
      host.replaceChildren();
      delete host.dataset.renderer;
    },
  };
}
