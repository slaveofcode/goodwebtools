import { describe, it, expect, afterEach, vi } from 'vitest';
import { chromeAiState, createChromeProvider, toPrompt } from './chrome-ai';

const g = globalThis as unknown as { LanguageModel?: unknown };
afterEach(() => { delete g.LanguageModel; });

describe('chrome built-in model', () => {
  it('is unsupported without LanguageModel', async () => {
    expect(await chromeAiState()).toBe('unsupported');
    await expect(createChromeProvider()).rejects.toThrow(/no built-in/);
  });

  it('reports availability and answers through a fresh session', async () => {
    const created: { initialPrompts?: unknown[] }[] = [];
    const destroy = vi.fn();
    g.LanguageModel = {
      availability: async () => 'available',
      create: async (o: { initialPrompts?: unknown[]; monitor?: (m: { addEventListener: (t: string, cb: (e: { loaded: number }) => void) => void }) => void }) => {
        created.push(o);
        o.monitor?.({ addEventListener: (_t, cb) => cb({ loaded: 1 }) });
        return { prompt: async (t: string) => `echo:${t}`, destroy };
      },
    };
    expect(await chromeAiState()).toBe('available');
    const progress: number[] = [];
    const p = await createChromeProvider(x => progress.push(x));
    expect(progress).toEqual([1]);
    const out = await p.chat([{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }, { role: 'user', content: 'go' }]);
    expect(out).toBe('echo:go');
    expect(created[1].initialPrompts).toEqual([{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }]);
    expect(destroy).toHaveBeenCalledTimes(2);
    expect(p.capable).toBeFalsy();
  });

  it('merges system messages and keeps it first', () => {
    expect(toPrompt([{ role: 'user', content: 'a' }, { role: 'system', content: 's1' }, { role: 'system', content: 's2' }, { role: 'user', content: 'b' }]))
      .toEqual({ initial: [{ role: 'system', content: 's1\n\ns2' }, { role: 'user', content: 'a' }], input: 'b' });
  });
});
