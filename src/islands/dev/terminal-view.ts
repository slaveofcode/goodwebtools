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
      return null; // compositions are sent as they change (compositionDiff)
  }
}

/**
 * What to send when the word being composed changes from `sent` to `next`: a DEL for
 * each character after the part they share, then the rest of `next` ('' when equal).
 */
export function compositionDiff(sent: string, next: string): string {
  const a = [...sent], b = [...next];
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) same++;
  return '\x7f'.repeat(a.length - same) + b.slice(same).join('');
}

/**
 * ghostty-web reads typing from key events only: it skips keydown with keyCode 229 and
 * cancels beforeinput, and it sends a composed word only when the word ends. Phone
 * keyboards (Android Gboard and others) send keyCode 229 and then the text in
 * beforeinput, or compose each word (underlined, with suggestions). So nothing was typed,
 * or nothing showed until the word ended. Handle both here:
 * - text, Enter and Backspace from beforeinput (key presses ghostty-web handles are
 *   cancelled, so they never reach beforeinput and nothing is sent twice);
 * - compositions as they change, letter by letter, with autocorrect's replacements as
 *   backspaces and the new letters. ghostty-web doesn't see composition events at all.
 */
function phoneKeyboardInput(host: HTMLElement, term: GhosttyInput): () => void {
  let composing = false;
  let sent = '';
  const send = (text: string) => { if (text) term.input(text, true); };
  // ghostty-web cancels every key press it sends, and a cancelled key press has no
  // beforeinput; so any beforeinput that arrives is typing it did not send.
  const onBeforeInput = (e: InputEvent) => {
    if (composing || e.isComposing) return;
    const text = phoneInputData(e.inputType, e.data);
    if (text === null) return;
    e.preventDefault();
    send(text);
  };
  const onCompositionStart = (e: CompositionEvent) => {
    e.stopPropagation();
    composing = true;
    sent = '';
  };
  const onCompositionUpdate = (e: CompositionEvent) => {
    e.stopPropagation();
    send(compositionDiff(sent, e.data ?? ''));
    sent = e.data ?? '';
  };
  const onCompositionEnd = (e: CompositionEvent) => {
    e.stopPropagation();
    send(compositionDiff(sent, e.data ?? ''));
    composing = false;
    sent = '';
    // The composed text also lands in the hidden field, or as text in the terminal's
    // editable box (ghostty-web removed it there; it no longer sees compositions).
    // Clear both so the keyboard starts the next word afresh.
    setTimeout(() => {
      if (composing) return;
      if (term.textarea) term.textarea.value = '';
      for (const n of [...host.childNodes]) if (n.nodeType === Node.TEXT_NODE) n.remove();
    }, 0);
  };
  const listeners: [string, EventListener][] = [
    ['beforeinput', onBeforeInput as EventListener],
    ['compositionstart', onCompositionStart as EventListener],
    ['compositionupdate', onCompositionUpdate as EventListener],
    ['compositionend', onCompositionEnd as EventListener],
  ];
  for (const [type, fn] of listeners) host.addEventListener(type, fn, true);
  return () => { for (const [type, fn] of listeners) host.removeEventListener(type, fn, true); };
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
