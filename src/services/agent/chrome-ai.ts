/**
 * Chrome's built-in model (Gemini Nano via the Prompt API, `LanguageModel`,
 * Chrome 148+ on desktop). Free and on-device: the conversation never leaves
 * the browser, and GoodWebTools downloads nothing — Chrome fetches the model
 * once and shares it across sites (it may already be there).
 */
import type { AgentProvider, ChatMessage } from './provider';

export type ChromeAiState = 'unsupported' | 'unavailable' | 'downloadable' | 'downloading' | 'available';

interface LmSession { prompt(input: string): Promise<string>; destroy(): void }
interface LmMonitor { addEventListener(type: 'downloadprogress', cb: (e: { loaded: number }) => void): void }
interface LmStatic {
  availability(opts?: object): Promise<Exclude<ChromeAiState, 'unsupported'>>;
  create(opts?: { initialPrompts?: { role: string; content: string }[]; monitor?: (m: LmMonitor) => void; expectedOutputs?: object[] }): Promise<LmSession>;
}

const OPTS = { expectedOutputs: [{ type: 'text', languages: ['en'] }] };

function lm(): LmStatic | null {
  const g = globalThis as unknown as { LanguageModel?: LmStatic };
  return g.LanguageModel && typeof g.LanguageModel.availability === 'function' ? g.LanguageModel : null;
}

/** Whether this browser has the built-in model, and whether Chrome still has to download it. */
export async function chromeAiState(): Promise<ChromeAiState> {
  const L = lm();
  if (!L) return 'unsupported';
  try { return await L.availability(OPTS); } catch { return 'unavailable'; }
}

/** Split a conversation into the session's opening prompts and the message to answer. */
export function toPrompt(messages: ChatMessage[]): { initial: ChatMessage[]; input: string } {
  const lastUser = messages.map(m => m.role).lastIndexOf('user');
  if (lastUser < 0) return { initial: messages, input: '' };
  // The system message must come first; drop any others (the Prompt API allows one).
  const before = messages.slice(0, lastUser);
  const system = before.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
  const rest = before.filter(m => m.role !== 'system');
  return { initial: [...(system ? [{ role: 'system' as const, content: system }] : []), ...rest], input: messages[lastUser].content };
}

/**
 * A provider backed by Chrome's built-in model. Creating it may start Chrome's
 * one-time model download (needs a click when the state is 'downloadable');
 * `onProgress` gets 0–1. Small model, so not `capable`: the agent gives it a
 * keyword-scoped set of tools, like the downloadable on-device models.
 */
export async function createChromeProvider(onProgress?: (p: number) => void): Promise<AgentProvider> {
  const L = lm();
  if (!L) throw new Error('This browser has no built-in AI model.');
  // Warm-up session: triggers (and reports) the download, and fails fast if the model can't run here.
  const warm = await L.create({ ...OPTS, monitor: m => m.addEventListener('downloadprogress', e => onProgress?.(e.loaded)) });
  warm.destroy();
  return {
    async chat(messages) {
      const { initial, input } = toPrompt(messages);
      const s = await L.create({ ...OPTS, initialPrompts: initial });
      try { return await s.prompt(input); } finally { s.destroy(); }
    },
  };
}
