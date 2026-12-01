// Pure helpers for exposing GoodWebTools to browser AI agents through WebMCP
// (document.modelContext.registerTool). The actions are the in-app assistant's
// executors, so an agent gets exactly what the assistant can do — on the
// user's own device, with the files the user put on the page.
import type { AgentExecutor, ExecResult } from '@/tools/agent/executors';
import { routeQuery } from '@/tools/agent/router.lib';
import { getToolById } from '@/registry/tools';

/** 'pdf-merge' → 'run_pdf_merge'. */
export function wmToolName(toolId: string): string {
  return `run_${toolId.replace(/[^a-z0-9]+/gi, '_')}`;
}

export interface JsonSchema { type: 'object'; properties: Record<string, { type: string; description: string }>; required: string[] }

/** JSON Schema for an action's parameters (files come from the page, not the schema). */
export function executorInputSchema(e: AgentExecutor): JsonSchema {
  const properties: JsonSchema['properties'] = {};
  const required: string[] = [];
  for (const p of e.params) {
    properties[p.key] = { type: p.type, description: p.default !== undefined ? `${p.label} (default ${p.default})` : p.label };
    if (p.default === undefined) required.push(p.key);
  }
  return { type: 'object', properties, required };
}

/** The page's files, arranged the way the action expects them. Throws a clear message when there aren't enough. */
export function mapPageFiles(e: AgentExecutor, files: File[]): { files: Record<string, File>; fileList?: File[] } {
  if (e.multiFile) {
    if (!files.length) throw new Error(`Ask the user to drop or choose ${e.multiFile.label} on this page first.`);
    return { files: {}, fileList: files };
  }
  if (files.length < e.files.length) {
    throw new Error(`Ask the user to drop or choose ${e.files.map(f => f.label).join(' and ')} on this page first.`);
  }
  return { files: Object.fromEntries(e.files.map((f, i) => [f.key, files[i]])) };
}

const size = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} bytes`);

/** What to tell the agent about a result. */
export function resultText(r: ExecResult, saved = false): string {
  const parts = [r.text?.trim()].filter(Boolean) as string[];
  if (saved && r.filename && r.blob) parts.push(`Saved ${r.filename} (${size(r.blob.size)}) to the user’s downloads.`);
  return parts.join('. ').replace(/\.\. /g, '. ') || 'Done.';
}

export interface ToolHit { id: string; name: string; category: string; summary: string; url: string }

/** Tools matching a request, best first, with their page URLs. */
/** How many of the query's words appear in a tool's name or id (tie-break for equally confident matches). */
function nameScore(query: string, id: string, name: string): number {
  const hay = `${id.replace(/-/g, ' ')} ${name}`.toLowerCase();
  return query.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && hay.includes(w)).length;
}

export function searchToolsResult(query: string, limit: number, origin: string): ToolHit[] {
  const n = Math.max(1, Math.min(10, limit));
  return routeQuery(query, 10).candidates
    .map((c, i) => ({ c, i, s: nameScore(query, c.id, c.name) }))
    .sort((a, b) => b.c.confidence - a.c.confidence || b.s - a.s || a.i - b.i)
    .slice(0, n)
    .map(({ c }) => ({
      id: c.id,
      name: c.name,
      category: c.category,
      summary: getToolById(c.id)?.summary ?? '',
      url: `${origin}${c.route.replace(/\/?$/, '/')}`,
    }));
}
