import { expect, type Locator } from '@playwright/test';

/**
 * Tool islands are server-rendered and hydrate later (ToolHost loads the tool's
 * chunk lazily), so their markup is visible before React has attached any handler.
 * A file set, select change or click in that window reaches no React handler and is
 * lost, and on a slow runner the window lasts seconds. Wait until React owns the
 * element: hydration puts a `__reactProps…` key on every DOM node it takes over.
 */
export async function waitForHydration(el: Locator, timeout = 60_000) {
  await expect.poll(
    () => el.evaluate(n => Object.keys(n).some(k => k.startsWith('__reactProps')), undefined, { timeout: 1_000 }).catch(() => false),
    { timeout, message: 'island never hydrated' },
  ).toBe(true);
  // Effects run just after that, and a saved game or draft is put back in one: let the page paint twice.
  await el.page().evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done))))).catch(() => {});
}
