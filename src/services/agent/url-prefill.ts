// Fill-in links for agents and people: /tools/<id>/?text=… puts the text into the
// tool's main text box (and ?text2=… into the second, e.g. Text Diff). Delivered
// the same way as the Companion extension's hand-off, once the tool has loaded.
import type { HandoffPayload } from '@/services/companion';

/** Longest text taken from a URL. */
export const MAX_URL_TEXT = 10_000;

export function urlPrefillPayload(search: string): HandoffPayload | null {
  const q = new URLSearchParams(search);
  const a = (q.get('text') ?? '').slice(0, MAX_URL_TEXT);
  if (!a) return null;
  const b = q.get('text2');
  return b ? { kind: 'texts', texts: [a, b.slice(0, MAX_URL_TEXT)] } : { kind: 'text', text: a };
}

/** On a tool page: fill the text box(es) from ?text= / ?text2=. */
export async function runUrlPrefill(): Promise<void> {
  if (typeof window === 'undefined' || /#gwt-handoff=/.test(window.location.hash)) return;
  const payload = urlPrefillPayload(window.location.search);
  if (!payload) return;
  const { deliverHandoff } = await import('@/services/companion-handoff');
  await deliverHandoff(document, payload);
}
