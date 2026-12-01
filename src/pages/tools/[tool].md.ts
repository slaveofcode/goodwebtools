import type { APIRoute, GetStaticPaths } from 'astro';
import { toolMarkdown, type LlmsTool } from '@/lib/llms';
import { webTools, ORIGIN } from '@/lib/llms-data';

// /tools/<id>.md: one tool as Markdown, linked from llms.txt.
export const getStaticPaths: GetStaticPaths = () => webTools().map(t => ({ params: { tool: t.id }, props: { tool: t } }));

export const GET: APIRoute = ({ props }) =>
  new Response(toolMarkdown((props as { tool: LlmsTool }).tool, ORIGIN), { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
