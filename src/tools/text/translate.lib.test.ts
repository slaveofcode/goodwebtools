import { describe, it, expect } from 'vitest';
import { splitForTranslation, joinTranslation, guessLanguage, MODELS, MAX_CHUNK } from './translate.lib';

describe('splitForTranslation', () => {
  it('keeps paragraphs and splits them into sentences', () => {
    const parts = splitForTranslation('Hello there. How are you?\n\nSecond paragraph!');
    expect(parts.map(p => p.text)).toEqual(['Hello there.', 'How are you?', 'Second paragraph!']);
    expect(parts.map(p => p.after)).toEqual([' ', '\n\n', '']);
  });
  it('splits an over-long sentence on commas, then on spaces, under the model limit', () => {
    const long = Array.from({ length: 80 }, (_, i) => `word${i}`).join(', ') + '.';
    const parts = splitForTranslation(long);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every(p => p.text.length <= MAX_CHUNK)).toBe(true);
  });
  it('leaves blank lines and empty input alone', () => {
    expect(splitForTranslation('')).toEqual([]);
    expect(splitForTranslation('  \n ')).toEqual([]);
  });
});

describe('joinTranslation', () => {
  it('puts translated pieces back with the original spacing', () => {
    const parts = splitForTranslation('Hello there. How are you?\n\nSecond paragraph!');
    expect(joinTranslation(parts, ['Halo.', 'Apa kabar?', 'Paragraf kedua!'])).toBe('Halo. Apa kabar?\n\nParagraf kedua!');
  });
});

describe('guessLanguage', () => {
  it.each([
    ['Saya sedang belajar membuat aplikasi yang bisa dipakai di ponsel.', 'id'],
    ['I am learning to build an app that works on my phone.', 'en'],
    ['Halo', null],
  ])('%s → %s', (text, lang) => {
    expect(guessLanguage(text)).toBe(lang);
  });
});

describe('MODELS', () => {
  it('has both directions between English and Indonesian', () => {
    expect(MODELS['en-id']).toBe('Xenova/opus-mt-en-id');
    expect(MODELS['id-en']).toBe('Xenova/opus-mt-id-en');
  });
});
