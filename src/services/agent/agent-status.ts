// A status signal for AI agents (and screen readers) driving a tool page: a
// visually hidden live region #gwt-agent-status, <html data-gwt-status> and a
// `gwt:status` event say whether the tool is working, done (and what it saved)
// or failed — so an agent knows when its result is ready instead of guessing.

export type AgentState = 'idle' | 'working' | 'done' | 'error';
export interface AgentStatus { state: AgentState; message: string; detail?: Record<string, unknown>; at: number }

export const STATUS_ID = 'gwt-agent-status';
const LABEL: Record<AgentState, string> = { idle: 'Ready', working: 'Working', done: 'Done', error: 'Error' };

let last: AgentStatus = { state: 'idle', message: '', at: 0 };

export function currentStatus(): AgentStatus {
  return last;
}

/** The live region, created on first use. */
export function ensureStatusElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById(STATUS_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = STATUS_ID;
    // aria-live without role="status", so it doesn't collide with a tool's own status line.
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('aria-atomic', 'true');
    el.className = 'sr-only';
    el.dataset.state = 'idle';
    document.body.appendChild(el);
  }
  return el;
}

export function announce(state: AgentState, message: string, detail?: Record<string, unknown>): void {
  last = { state, message, detail, at: Date.now() };
  if (typeof document === 'undefined') return;
  const el = ensureStatusElement();
  if (el) {
    el.dataset.state = state;
    el.dataset.message = message;
    // Errors and progress are already on the page (the alert, the progress
    // bar); repeating their words here would make screen readers say them
    // twice. The full message is in data-message, get_status and the event.
    el.textContent = state === 'error' ? 'Error — see the message on the page'
      : state === 'working' ? `Working${/\d+%$/.test(message) ? ` ${message.match(/\d+%$/)![0]}` : ''}`
      : `${LABEL[state]}: ${message}`;
  }
  document.documentElement.dataset.gwtStatus = state;
  window.dispatchEvent(new CustomEvent('gwt:status', { detail: last }));
}

const human = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** A tool saved a file: tell agents what and how big. */
export function announceDownload(blob: Blob, filename: string): void {
  announce('done', `Downloaded ${filename} (${human(blob.size)})`, { filename, size: blob.size, type: blob.type });
}
