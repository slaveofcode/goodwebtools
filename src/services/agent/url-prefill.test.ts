import { describe, it, expect } from 'vitest';
import { urlPrefillPayload } from './url-prefill';

describe('urlPrefillPayload — ?text= fills a tool’s text box', () => {
  it('one box from ?text=', () => {
    expect(urlPrefillPayload('?text=hello%20world')).toEqual({ kind: 'text', text: 'hello world' });
  });
  it('two boxes from ?text= and ?text2= (e.g. Text Diff)', () => {
    expect(urlPrefillPayload('?text=a&text2=b')).toEqual({ kind: 'texts', texts: ['a', 'b'] });
  });
  it('nothing without ?text=', () => {
    expect(urlPrefillPayload('')).toBeNull();
    expect(urlPrefillPayload('?n=5')).toBeNull();
    expect(urlPrefillPayload('?text=')).toBeNull();
  });
  it('keeps very long text bounded (URLs are no place for documents)', () => {
    const p = urlPrefillPayload(`?text=${'x'.repeat(20_000)}`);
    expect(p && p.kind === 'text' && p.text.length).toBe(10_000);
  });
});
