import { test, expect, type Page } from '@playwright/test';

// Ask Agent defaults to the free cloud keys: OpenRouter first, Groq once
// OpenRouter hits its limit. Chrome's built-in model is its own tab (no
// download, no key). Model and APIs are faked.

// The first visit to a page on a fresh dev server compiles it, which on CI can
// take well over the default waits.
test.describe.configure({ timeout: 120_000 });
const COLD = { timeout: 60_000 };

async function fakeChromeAi(page: Page, state: 'available' | 'downloadable') {
  await page.addInitScript(st => {
    let ready = st === 'available';
    (globalThis as unknown as { LanguageModel: unknown }).LanguageModel = {
      availability: async () => (ready ? 'available' : st),
      create: async (o: { monitor?: (m: { addEventListener: (t: string, cb: (e: { loaded: number }) => void) => void }) => void }) => {
        o?.monitor?.({ addEventListener: (_t, cb) => { cb({ loaded: 0.5 }); cb({ loaded: 1 }); } });
        ready = true;
        return { prompt: async () => 'Hello from the built-in model', destroy() {} };
      },
    };
  }, state);
}

// The test Chromium may ship its own LanguageModel; hide it for the cloud cases.
const noChromeAi = (page: Page) => page.addInitScript(() => { delete (globalThis as unknown as { LanguageModel?: unknown }).LanguageModel; });

const reply = (text: string) => ({ id: 'x', choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }] });

test('the free cloud keys are the default even where Chrome has its own model', async ({ page }) => {
  await fakeChromeAi(page, 'available');
  await page.goto('/ask-agent');
  await expect(page.getByRole('button', { name: 'Built-in (Chrome)' })).toHaveAttribute('aria-pressed', 'false', COLD);
  await expect(page.getByRole('button', { name: 'Cloud (API key)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('cloud-preset')).toHaveValue('free');
});

test('Chrome’s built-in model, once picked, connects without a click (and on later visits)', async ({ page }) => {
  await fakeChromeAi(page, 'available');
  await page.goto('/ask-agent');
  await page.getByRole('button', { name: 'Built-in (Chrome)' }).click({ timeout: 60_000 });
  await expect(page.getByText(/Using Chrome’s built-in AI/)).toBeVisible();
  await page.getByTestId('agent-input').fill('hi');
  await page.getByTestId('agent-send').click();
  await expect(page.getByTestId('agent-messages')).toContainText('Hello from the built-in model');
  await page.reload();
  await expect(page.getByText(/Using Chrome’s built-in AI/)).toBeVisible(COLD);
});

test('when Chrome still has to download its model, one click starts it', async ({ page }) => {
  await fakeChromeAi(page, 'downloadable');
  await page.goto('/ask-agent');
  await page.getByRole('button', { name: 'Built-in (Chrome)' }).click({ timeout: 60_000 });
  await expect(page.getByText(/Chrome can download its built-in AI model once/)).toBeVisible(COLD);
  await page.getByRole('button', { name: 'Use Chrome’s built-in AI' }).click();
  await expect(page.getByTestId('agent-input')).toBeVisible();
});

test('without Chrome’s model: free keys, OpenRouter first, Groq when OpenRouter is at its limit', async ({ page }) => {
  await noChromeAi(page);
  const hits: string[] = [];
  await page.route('https://openrouter.ai/api/v1/chat/completions', async route => {
    hits.push(`openrouter:${route.request().postDataJSON().model}`);
    await route.fulfill({ status: 429, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: { message: 'Rate limit exceeded: free-models-per-day', code: 429 } }) });
  });
  await page.route('https://api.groq.com/openai/v1/chat/completions', async route => {
    hits.push(`groq:${route.request().postDataJSON().model}`);
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(reply('Hi from Groq')) });
  });
  await page.goto('/ask-agent');
  await expect(page.getByRole('button', { name: 'Cloud (API key)' })).toHaveAttribute('aria-pressed', 'true', COLD);
  await expect(page.getByTestId('cloud-preset')).toHaveValue('free');
  await expect(page.getByRole('link', { name: /Get a free key \(OpenRouter\)/ })).toHaveAttribute('href', 'https://openrouter.ai/settings/keys');
  await page.getByTestId('free-key-openrouter').fill('sk-or-test');
  await page.getByTestId('free-key-groq').fill('gsk-test');
  await page.getByRole('button', { name: 'Use', exact: true }).click();
  await page.getByTestId('agent-input').fill('hi');
  await page.getByTestId('agent-send').click();
  await expect(page.getByTestId('agent-messages')).toContainText('Hi from Groq');
  await expect(page.getByTestId('agent-provider-note')).toContainText('OpenRouter hit its free limit — now answering with Groq.');
  expect(hits).toEqual(['openrouter:openrouter/free', 'groq:openai/gpt-oss-120b']);
});

test('an OpenRouter key alone works', async ({ page }) => {
  await noChromeAi(page);
  await page.route('https://openrouter.ai/api/v1/chat/completions', route =>
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(reply('Hi from OpenRouter')) }));
  await page.goto('/ask-agent');
  await expect(page.getByTestId('free-key-openrouter')).toBeVisible(COLD);
  await page.getByTestId('free-key-openrouter').fill('sk-or-test');
  await page.getByRole('button', { name: 'Use', exact: true }).click();
  await page.getByTestId('agent-input').fill('hi');
  await page.getByTestId('agent-send').click();
  await expect(page.getByTestId('agent-messages')).toContainText('Hi from OpenRouter');
  await expect(page.getByTestId('agent-provider-note')).toHaveCount(0);
});
