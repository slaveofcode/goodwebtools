import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { putDroppedFiles, peekDroppedFiles, takeDroppedFiles } from './handoff';
import { deliverFiles } from './companion-handoff';
import { runDropHandoff, DROP_HASH } from './drop-handoff';

/** Mark an element as React-owned, as hydration does. */
const hydrate = <T extends Element>(el: T) => Object.assign(el, { __reactProps$test: {} });
const pdf = () => new File(['%PDF-1.4'], 'a.pdf', { type: 'application/pdf' });
const png = () => new File(['x'], 'b.png', { type: 'image/png' });

// jsdom lacks DataTransfer; a minimal stand-in that builds a FileList-like array.
class DT { files: File[] = []; items = { add: (f: File) => { this.files.push(f); } }; }

function fileInput(multiple = false) {
  document.body.innerHTML = `<input type="file" id="f" ${multiple ? 'multiple' : ''}>`;
  const input = hydrate(document.getElementById('f') as HTMLInputElement);
  Object.defineProperty(input, 'files', { writable: true, value: null });
  return input;
}

beforeEach(async () => {
  vi.stubGlobal('DataTransfer', DT);
  await takeDroppedFiles(); // start empty
  history.replaceState(null, '', '/tools/pdf-compress/');
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('parked dropped files', () => {
  it('round-trips files and consumes them', async () => {
    await putDroppedFiles([pdf()]);
    expect(await peekDroppedFiles()).toEqual({ names: ['a.pdf'], slug: 'pdf' });
    const got = await takeDroppedFiles();
    expect(got?.length).toBe(1);
    expect(got?.[0].name).toBe('a.pdf');
    expect(got?.[0].type).toBe('application/pdf');
    expect(await takeDroppedFiles()).toBeNull();
  });

  it('drops expired files', async () => {
    await putDroppedFiles([pdf()]);
    expect(await takeDroppedFiles(-1)).toBeNull();
  });
});

describe('deliverFiles', () => {
  it('delivers only the first file to a single-file picker', async () => {
    const input = fileInput(false);
    const onChange = vi.fn();
    input.addEventListener('change', onChange);
    expect(await deliverFiles(document, [pdf(), png()], 500)).toBe(true);
    expect((input.files as unknown as File[]).length).toBe(1);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('delivers all files to a multiple picker', async () => {
    const input = fileInput(true);
    expect(await deliverFiles(document, [pdf(), png()], 500)).toBe(true);
    expect((input.files as unknown as File[]).length).toBe(2);
  });
});

describe('deliverFiles into text tools', () => {
  it('delivers a text file into the first text box when the tool has no file picker', async () => {
    document.body.innerHTML = '<textarea id="t"></textarea>';
    const box = hydrate(document.getElementById('t') as HTMLTextAreaElement);
    const onInput = vi.fn();
    box.addEventListener('input', onInput);
    const txt = new File(['hello world'], 'notes.txt', { type: 'text/plain' });
    expect(await deliverFiles(document, [txt], 500, 10)).toBe(true);
    expect(box.value).toBe('hello world');
    expect(onInput).toHaveBeenCalledOnce();
  });

  it('never pours a binary file into a text box', async () => {
    document.body.innerHTML = '<textarea id="t"></textarea>';
    const box = hydrate(document.getElementById('t') as HTMLTextAreaElement);
    expect(await deliverFiles(document, [pdf()], 100, 10)).toBe(false);
    expect(box.value).toBe('');
  });
});

describe('runDropHandoff', () => {
  it('runs only with the drop hash', async () => {
    fileInput();
    await putDroppedFiles([pdf()]);
    expect(await runDropHandoff(false, document)).toBe(false);
    expect(await peekDroppedFiles()).not.toBeNull();
  });

  it('keeps the parked files when the page is about to reload', async () => {
    fileInput();
    await putDroppedFiles([pdf()]);
    location.hash = DROP_HASH;
    expect(await runDropHandoff(true, document)).toBe(false);
    expect(await peekDroppedFiles()).not.toBeNull();
    expect(location.hash).toBe(DROP_HASH);
  });

  it('consumes and clears the hash when delivered', async () => {
    const input = fileInput();
    await putDroppedFiles([pdf()]);
    location.hash = DROP_HASH;
    expect(await runDropHandoff(false, document)).toBe(true);
    expect(location.hash).toBe('');
    expect((input.files as unknown as File[])[0].name).toBe('a.pdf');
    expect(await peekDroppedFiles()).toBeNull();
  });
});
