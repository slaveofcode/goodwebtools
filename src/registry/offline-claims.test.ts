import { describe, expect, it } from 'vitest';
import seo from './tool-seo.ts?raw';
import categories from './categories.ts?raw';
import objects from './objects.ts?raw';
import ui from '../i18n/ui.ts?raw';

// Pages can't be opened without a connection (no service worker is registered), so the text must not promise it.
describe('offline claims', () => {
  it.each(Object.entries({ seo, categories, objects, ui }))('%s does not promise that the site works offline', (_, text) => {
    const bad = text.split('\n').filter(l => /(is|as|adalah|sebagai) (a )?PWA\b|(\bit|, |\. |and |dan |jadi )(also )?(works?|bekerja|bisa) offline\./i.test(l));
    expect(bad).toEqual([]);
  });
});
