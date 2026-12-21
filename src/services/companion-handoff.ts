// Receives data the GoodWebTools Companion extension hands to a tool page — an
// image or selected text from a right-click menu, a URL from the launcher — and
// loads it into the tool as if the user had picked the file or pasted the text.
//
// Delivery is generic: the first file input gets the file, the first editable
// text box gets the text. That covers almost every tool without per-tool code.
import { requestHandoff, type HandoffPayload } from './companion';

const HASH_KEY = 'gwt-handoff';

/** The handoff id from a `#gwt-handoff=<id>` hash, or null. */
export function handoffIdFromHash(hash: string): string | null {
  const m = new RegExp(`^#${HASH_KEY}=([A-Za-z0-9-]{8,64})$`).exec(hash);
  return m ? m[1] : null;
}

/** Turn a file payload into a File. */
export function payloadToFile(p: Extract<HandoffPayload, { kind: 'file' }>): File {
  const bin = atob(p.base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], p.name || 'file', { type: p.type || 'application/octet-stream' });
}

const hydrated = (el: Element) => Object.keys(el).some(k => k.startsWith('__reactProps'));
const visible = (el: HTMLElement) => !el.closest('[hidden]') && el.getAttribute('aria-hidden') !== 'true';

type Box = HTMLInputElement | HTMLTextAreaElement;

/** Editable text boxes, text areas first (they're where tools take their main input). */
function textBoxes(root: ParentNode): Box[] {
  const boxes = [...root.querySelectorAll<Box>('textarea, input[type=text], input:not([type])')]
    .filter(el => !el.readOnly && !el.disabled && visible(el));
  const areas = boxes.filter(el => el instanceof HTMLTextAreaElement);
  return areas.length ? areas : boxes;
}

/** The element(s) a payload goes into, once React owns them. */
function findTargets(root: ParentNode, p: HandoffPayload): Box[] | null {
  if (p.kind === 'file') {
    const input = root.querySelector<HTMLInputElement>('input[type=file]');
    return input && hydrated(input) ? [input] : null;
  }
  const boxes = textBoxes(root);
  if (p.kind === 'texts') {
    const want = boxes.slice(0, p.texts.length);
    return want.length === p.texts.length && want.every(hydrated) ? want : null;
  }
  const box = boxes[p.field ?? 0] ?? (p.field ? null : boxes[0]);
  return box && hydrated(box) ? [box] : null;
}

/** Set a text box's value the way React notices. */
function setText(el: Box, text: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, text);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Put the payload into the element(s), firing the events React listens for. */
function inject(els: Box[], p: HandoffPayload): void {
  if (p.kind === 'file' && els[0] instanceof HTMLInputElement) {
    const dt = new DataTransfer();
    dt.items.add(payloadToFile(p));
    els[0].files = dt.files;
    els[0].dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  if (p.kind === 'texts') { els.forEach((el, i) => setText(el, p.texts[i])); els[0]?.focus(); return; }
  if (p.kind === 'text') { setText(els[0], p.text); els[0].focus(); }
}

/** Wait (up to `timeoutMs`) for the tool to hydrate, then load the payload into it. Resolves whether it was delivered. */
export function deliverHandoff(root: ParentNode, p: HandoffPayload, timeoutMs = 20000, stepMs = 150): Promise<boolean> {
  return new Promise(resolve => {
    const started = Date.now();
    const tick = () => {
      const els = findTargets(root, p);
      if (els) { inject(els, p); resolve(true); return; }
      if (Date.now() - started > timeoutMs) { resolve(false); return; }
      setTimeout(tick, stepMs);
    };
    tick();
  });
}

const TEXT_EXTS = new Set(['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'jsonl', 'yaml', 'yml', 'xml', 'toml', 'sql', 'js', 'css', 'html', 'htm', 'ini', 'log', 'env', 'srt', 'vtt']);
const MAX_TEXT_BYTES = 5 * 1024 * 1024;

/** A file whose content can sensibly go into a text box. */
export function isTextFile(f: File): boolean {
  const ext = f.name.includes('.') ? f.name.split('.').pop()!.toLowerCase() : '';
  return f.size <= MAX_TEXT_BYTES && (f.type.startsWith('text/') || TEXT_EXTS.has(ext) || f.type === 'application/json');
}

/**
 * Wait (up to `timeoutMs`) for the tool to hydrate, then load the files into its
 * file picker — all of them when the picker takes several, else the first. A tool
 * with no file picker (Word Counter, JSON Formatter…) gets a text file's content
 * in its first text box instead. Resolves whether anything was delivered.
 */
export function deliverFiles(root: ParentNode, files: File[], timeoutMs = 20000, stepMs = 150): Promise<boolean> {
  return new Promise(resolve => {
    const started = Date.now();
    const tick = () => {
      const input = root.querySelector<HTMLInputElement>('input[type=file]');
      if (input && hydrated(input) && files.length) {
        const dt = new DataTransfer();
        for (const f of input.multiple ? files : files.slice(0, 1)) dt.items.add(f);
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        resolve(true);
        return;
      }
      const box = input ? undefined : textBoxes(root)[0];
      if (box && hydrated(box) && files[0] && isTextFile(files[0])) {
        void files[0].text().then(text => { setText(box, text); box.focus(); resolve(true); }, () => resolve(false));
        return;
      }
      if (Date.now() - started > timeoutMs) { resolve(false); return; }
      setTimeout(tick, stepMs);
    };
    tick();
  });
}

/** On a tool page: if the URL carries a handoff id, fetch the payload from the extension and load it. */
export async function runHandoff(): Promise<void> {
  if (typeof window === 'undefined') return;
  const id = handoffIdFromHash(window.location.hash);
  if (!id) return;
  // Drop the id from the URL straight away: it's single-use and shouldn't be bookmarked or shared.
  history.replaceState(history.state, '', window.location.pathname + window.location.search);
  const payload = await requestHandoff(id);
  if (payload) await deliverHandoff(document, payload);
}
