// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { announce, currentStatus, STATUS_ID, ensureStatusElement } from './agent-status';

beforeEach(() => { document.body.innerHTML = ''; delete document.documentElement.dataset.gwtStatus; });

describe('agent status — a signal agents can read when a tool is done', () => {
  it('writes the state and message to a live region and the <html> element', () => {
    ensureStatusElement();
    const events: string[] = [];
    window.addEventListener('gwt:status', e => events.push((e as CustomEvent).detail.state));
    announce('done', 'Downloaded merged.pdf (120 KB)', { filename: 'merged.pdf' });
    const el = document.getElementById(STATUS_ID)!;
    expect(el.getAttribute('aria-live')).toBe('polite');
    expect(el.dataset.state).toBe('done');
    expect(el.textContent).toBe('Done: Downloaded merged.pdf (120 KB)');
    expect(document.documentElement.dataset.gwtStatus).toBe('done');
    expect(events).toEqual(['done']);
    expect(currentStatus()).toMatchObject({ state: 'done', message: 'Downloaded merged.pdf (120 KB)', detail: { filename: 'merged.pdf' } });
  });
  it('creates the element when needed and reports errors and work in progress', () => {
    announce('working', 'Compressing… 40%');
    expect(document.getElementById(STATUS_ID)!.textContent).toBe('Working 40%');
    expect(document.getElementById(STATUS_ID)!.dataset.message).toBe('Compressing… 40%');
    announce('error', 'This video has no audio track.');
    expect(document.getElementById(STATUS_ID)!.textContent).toBe('Error — see the message on the page');
    expect(document.getElementById(STATUS_ID)!.dataset.message).toBe('This video has no audio track.');
  });
});
