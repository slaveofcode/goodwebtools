import type { APIRoute } from 'astro';
import { llmsIndex } from '@/lib/llms';
import { llmsData } from '@/lib/llms-data';

// llms.txt: a plain-text map of the site for AI models and agents.
export const GET: APIRoute = async () =>
  new Response(llmsIndex(await llmsData()), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
