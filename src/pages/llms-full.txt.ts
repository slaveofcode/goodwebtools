import type { APIRoute } from 'astro';
import { llmsFull } from '@/lib/llms';
import { llmsData } from '@/lib/llms-data';

// llms-full.txt: every tool page and guide in one plain-text file.
export const GET: APIRoute = async () =>
  new Response(llmsFull(await llmsData()), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
