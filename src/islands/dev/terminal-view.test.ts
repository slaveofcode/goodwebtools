import { describe, it, expect } from 'vitest';
import { phoneInputData } from './terminal-view';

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
