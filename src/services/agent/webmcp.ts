// WebMCP: lets browser AI agents (e.g. Gemini in Chrome) call GoodWebTools
// actions directly — document.modelContext.registerTool — instead of clicking
// through the page. Feature-detected: a no-op in browsers without it.
// Site-wide: search_tools, get_tool_instructions, open_tool, get_status.
// On a tool page: that tool's actions (run_<id>), using the files the user put
// on the page. Everything runs in the user's tab; nothing is uploaded.
import type { AgentExecutor } from '@/tools/agent/executors';
import { getToolById } from '@/registry/tools';
import { wmToolName, executorInputSchema, mapPageFiles, resultText, searchToolsResult } from './webmcp.lib';
import { getPageFiles, getAllPageFiles } from './page-files';
import { announce, currentStatus } from './agent-status';

interface WmTool {
  name: string;
  description: string;
  inputSchema: object;
  execute: (input: Record<string, unknown>, ctx?: { signal?: AbortSignal }) => Promise<unknown>;
  annotations?: { readOnlyHint?: boolean; consequentialHint?: boolean; untrustedContentHint?: boolean };
}
interface ModelContext { registerTool(tool: WmTool, opts?: { signal?: AbortSignal }): unknown }

/** The browser's WebMCP entry point, if any (document.modelContext; navigator.modelContext in early builds). */
export function modelContext(): ModelContext | null {
  if (typeof document === 'undefined') return null;
  const mc = (document as unknown as { modelContext?: ModelContext }).modelContext
    ?? (navigator as unknown as { modelContext?: ModelContext }).modelContext;
  return mc && typeof mc.registerTool === 'function' ? mc : null;
}

function register(tools: WmTool[]): () => void {
  const mc = modelContext();
  if (!mc) return () => {};
  const ctrl = new AbortController();
  for (const t of tools) {
    try { void Promise.resolve(mc.registerTool(t, { signal: ctrl.signal })).catch(() => {}); } catch { /* duplicate or unsupported */ }
  }
  return () => ctrl.abort();
}

const langPrefix = () => (document.documentElement.lang?.startsWith('id') ? '/id' : '');

/** Tools available on every page. Returns an unregister function. */
export function registerSiteTools(): () => void {
  const origin = location.origin;
  return register([
    {
      name: 'search_tools',
      description: 'Find GoodWebTools tools for a task (e.g. "compress a PDF", "make a QR code", "jadwal sholat Bandung"). Returns the best matches with id, name, summary and URL. All tools run in the user’s browser; files are never uploaded.',
      inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'What the user wants to do' }, limit: { type: 'number', description: 'Max results (1–10, default 5)' } }, required: ['query'] },
      annotations: { readOnlyHint: true },
      execute: async ({ query, limit }) => searchToolsResult(String(query ?? ''), Number(limit) || 5, origin),
    },
    {
      name: 'get_tool_instructions',
      description: 'Read how a GoodWebTools tool works: what it does, step-by-step use, and FAQ (Markdown).',
      inputSchema: { type: 'object', properties: { tool_id: { type: 'string', description: 'Tool id from search_tools' } }, required: ['tool_id'] },
      annotations: { readOnlyHint: true },
      execute: async ({ tool_id }, ctx) => {
        const id = String(tool_id ?? '');
        if (!getToolById(id)) throw new Error(`Unknown tool id: ${id}`);
        const res = await fetch(`/tools/${encodeURIComponent(id)}.md`, { signal: ctx?.signal });
        if (!res.ok) throw new Error(`No instructions for ${id}`);
        return res.text();
      },
    },
    {
      name: 'open_tool',
      description: 'Open a GoodWebTools tool page in this tab. Optionally pre-fill its main text box (text) and a second box (text2, e.g. Text Diff). After it opens, use that page’s run_* action if it has one, or interact with the page.',
      inputSchema: {
        type: 'object',
        properties: { tool_id: { type: 'string', description: 'Tool id from search_tools' }, text: { type: 'string', description: 'Text to put in the tool’s main box' }, text2: { type: 'string', description: 'Text for a second box' } },
        required: ['tool_id'],
      },
      execute: async ({ tool_id, text, text2 }) => {
        const tool = getToolById(String(tool_id ?? ''));
        if (!tool) throw new Error(`Unknown tool id: ${String(tool_id)}`);
        const q = new URLSearchParams();
        if (text) q.set('text', String(text));
        if (text2) q.set('text2', String(text2));
        const url = `${langPrefix()}${tool.route.replace(/\/?$/, '/')}${q.toString() ? `?${q}` : ''}`;
        location.assign(url);
        return `Opening ${tool.name}: ${location.origin}${url}`;
      },
    },
    {
      name: 'get_status',
      description: 'What the current GoodWebTools page is doing: idle, working (with progress), done (with the file it saved) or error (with the message).',
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true },
      execute: async () => currentStatus(),
    },
  ]);
}

/** The current tool page's actions. Returns an unregister function. */
export function registerPageTools(toolId: string): () => void {
  if (!modelContext()) return () => {};
  let off = () => {};
  let gone = false;
  // The executors module is loaded only when a WebMCP browser is on a tool page.
  void import('@/tools/agent/executors').then(({ AGENT_EXECUTORS }) => {
    if (!gone) off = registerActions(AGENT_EXECUTORS.filter(e => (e.page ?? e.toolId) === toolId));
  });
  return () => { gone = true; off(); };
}

function registerActions(actions: AgentExecutor[]): () => void {
  if (!actions.length) return () => {};
  return register(actions.map(e => ({
    name: wmToolName(e.toolId),
    description: `${e.description}.${e.files.length || e.multiFile ? ' Uses the file(s) the user dropped or chose on this page — ask them to add the file first.' : ''} Runs on the user’s device; results that are files are saved to their downloads.`,
    inputSchema: executorInputSchema(e),
    execute: async input => {
      const params = Object.fromEntries(e.params.map(p => [p.key, (input[p.key] ?? p.default ?? '') as string | number]));
      const needsFiles = e.files.length > 0 || !!e.multiFile;
      const mapped = needsFiles ? mapPageFiles(e, e.multiFile ? getAllPageFiles() : getPageFiles()) : { files: {} };
      announce('working', e.description);
      try {
        const r = await e.execute({ ...mapped, params }, p => announce('working', `${e.description} ${Math.round(p * 100)}%`));
        let saved = false;
        let blob = r.blob;
        if (!blob && r.dataUrl && r.filename) blob = await (await fetch(r.dataUrl)).blob();
        if (blob && r.filename) {
          const { downloadService } = await import('@/services/download');
          await downloadService.download(blob, r.filename);
          saved = true;
        } else {
          announce('done', r.text?.slice(0, 200) ?? 'Done');
        }
        return resultText({ ...r, blob }, saved);
      } catch (err) {
        announce('error', err instanceof Error ? err.message : String(err));
        throw err;
      }
    },
  })));
}
