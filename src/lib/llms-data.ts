// Gathers the site's tools, categories and guides for the llms.txt endpoints (build time).
import { tools } from '@/registry/tools';
import { getToolSeo } from '@/registry/tool-seo';
import { categories, categoryDescriptions } from '@/registry/categories';
import { guidesFor, splitGuideId } from '@/lib/guides';
import type { LlmsData, LlmsTool } from './llms';

export const ORIGIN = 'https://goodwebtools.com';

/** Tools that exist on the web site (desktop-only tools are left out). */
export function webTools(): LlmsTool[] {
  return tools
    .filter(t => !t.desktopOnly)
    .map(t => ({ id: t.id, name: t.name, category: t.category, summary: t.summary, seo: getToolSeo(t.id, 'en') }));
}

export async function llmsData(): Promise<LlmsData> {
  const guides = (await guidesFor('en')).map(g => ({
    title: g.data.title,
    description: g.data.description,
    url: `/guides/${splitGuideId(g.id).slug}/`,
    body: g.body ?? '',
  }));
  return {
    tools: webTools(),
    categories: categories.map(c => ({ name: c, description: categoryDescriptions[c] })),
    guides,
    origin: ORIGIN,
  };
}
