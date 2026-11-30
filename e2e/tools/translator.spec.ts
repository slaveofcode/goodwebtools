import { test, expect } from '@playwright/test';

// Translator UI with the dev-only stub model (?e2e): splitting, direction,
// swap and the language hint. The real model is exercised by hand (100 MB).
test('translates piece by piece, keeps paragraphs, and swaps direction', async ({ page }) => {
  await page.goto('/tools/translator/?e2e');
  const box = page.getByPlaceholder('Type or paste text to translate…');
  await page.waitForFunction(() => {
    const t = document.querySelector('textarea');
    return !!t && Object.keys(t).some(k => k.startsWith('__reactProps'));
  });
  await box.fill('Hello there. How are you?\n\nSecond paragraph!');
  await page.getByRole('button', { name: 'Translate' }).click();
  await expect(page.getByTestId('translation')).toHaveValue('[en-id] Hello there. [en-id] How are you?\n\n[en-id] Second paragraph!');
  await page.getByRole('button', { name: 'Swap languages' }).click();
  await expect(page.getByTestId('from-lang')).toHaveText('Indonesian');
  await expect(box).toHaveValue(/^\[en-id\] Hello there\./);
});

test('suggests switching when the text is in the other language', async ({ page }) => {
  await page.goto('/tools/translator/?e2e');
  await page.waitForFunction(() => {
    const t = document.querySelector('textarea');
    return !!t && Object.keys(t).some(k => k.startsWith('__reactProps'));
  });
  await page.getByPlaceholder('Type or paste text to translate…').fill('Saya sedang belajar membuat aplikasi yang bisa dipakai di ponsel.');
  await expect(page.getByText('This looks like Indonesian.')).toBeVisible();
  await page.getByRole('button', { name: 'Switch direction' }).click();
  await expect(page.getByTestId('from-lang')).toHaveText('Indonesian');
});
