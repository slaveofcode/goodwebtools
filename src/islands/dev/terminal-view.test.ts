import { describe, it, expect } from 'vitest';
import { phoneInputData, compositionDiff } from './terminal-view';

describe('phoneInputData', () => {
  it('sends typed text', () => {
    expect(phoneInputData('insertText', 'a')).toBe('a');
    expect(phoneInputData('insertReplacementText', 'word')).toBe('word');
  });
  it('turns Enter into a carriage return and Backspace into DEL', () => {
    expect(phoneInputData('insertLineBreak', null)).toBe('\r');
    expect(phoneInputData('insertParagraph', null)).toBe('\r');
    expect(phoneInputData('deleteContentBackward', null)).toBe('\x7f');
  });
  it('leaves compositions and empty text alone', () => {
    expect(phoneInputData('insertCompositionText', 'wor')).toBeNull();
    expect(phoneInputData('insertFromComposition', 'word')).toBeNull();
    expect(phoneInputData('insertText', '')).toBeNull();
    expect(phoneInputData('insertFromPaste', 'x')).toBeNull();
  });
});

describe('compositionDiff', () => {
  it('sends only the new letters as a word grows', () => {
    expect(compositionDiff('', 'w')).toBe('w');
    expect(compositionDiff('wo', 'wor')).toBe('r');
    expect(compositionDiff('word', 'word')).toBe('');
  });
  it('backspaces over what changed, then types the replacement', () => {
    expect(compositionDiff('teh', 'the')).toBe('\x7f\x7fhe');
    expect(compositionDiff('word', 'wo')).toBe('\x7f\x7f');
    expect(compositionDiff('abc', '')).toBe('\x7f\x7f\x7f');
  });
  it('counts characters, not UTF-16 units', () => {
    expect(compositionDiff('ab😀', 'ab')).toBe('\x7f');
  });
});
