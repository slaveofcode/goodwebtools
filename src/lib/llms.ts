// Plain-text descriptions of the site for AI models and agents, following the
// llms.txt convention (https://llmstxt.org): /llms.txt is a map with links,
// /llms-full.txt the whole content, and /tools/<id>.md one tool per page.
// Pure: built from the tool registry, the SEO copy and the guides at build time.

export interface LlmsTool {
  id: string;
  name: string;
  category: string;
  summary: string;
  seo?: { title: string; description: string; intro: string; howTo: string[]; faqs: { q: string; a: string }[] };
}
export interface LlmsGuide { title: string; url: string; description: string; body: string }
export interface LlmsData { tools: LlmsTool[]; categories: { name: string; description: string }[]; guides: LlmsGuide[]; origin: string }

const SUMMARY = 'Free, privacy-first web tools that run entirely in your browser: PDF, image, video and audio, documents, developer, calculators and more. Files are processed on the device and never uploaded; no sign-up. Every tool has an English page and an Indonesian (Bahasa Indonesia) page.';

const toolUrl = (origin: string, id: string, lang?: 'id') => `${origin}${lang ? '/id' : ''}/tools/${id}/`;

/** One tool as Markdown: what it does, how to use it, FAQ, where it lives. */
export function toolMarkdown(t: LlmsTool, origin: string): string {
  const s = t.seo;
  const parts = [
    `# ${s?.title ?? t.name}`,
    `> ${s?.description ?? t.summary}`,
    `URL: ${toolUrl(origin, t.id)}\nIndonesian: ${toolUrl(origin, t.id, 'id')}\nCategory: ${t.category}`,
  ];
  if (s?.intro) parts.push(`## What it does\n\n${s.intro}`);
  if (s?.howTo?.length) parts.push(`## How to use\n\n${s.howTo.map((h, i) => `${i + 1}. ${h}`).join('\n')}`);
  if (s?.faqs?.length) parts.push(`## FAQ\n\n${s.faqs.map(f => `### ${f.q}\n\n${f.a}`).join('\n\n')}`);
  parts.push('This tool runs entirely in the browser; files and text stay on the user’s device.');
  return parts.join('\n\n') + '\n';
}

/** How a browser agent drives a tool page (fill-in links, status signal, WebMCP). */
const AGENTS = (origin: string) => `## For agents

Agents that use a browser can work a tool page directly; everything still runs in the user's tab.

- Fill-in links: add \`?text=\` to a text tool's URL to fill its main box, and \`?text2=\` for a second box (e.g. ${origin}/tools/text-diff/?text=a&text2=b). Some tools also read \`?n=\`, \`?size=\` or \`?url=\`.
- Status: the page reports progress in an element \`#gwt-agent-status\` (and \`<html data-gwt-status>\`): \`idle\`, \`working\`, \`done\` (e.g. "Done: Downloaded merged.pdf (1.2 MB)") or \`error\`; its \`data-state\` and \`data-message\` attributes hold the state and the full message (an error's text is also shown on the page). It also fires a \`gwt:status\` event.
- Files: the user picks or drops files on the page; agents can't upload them for the user.
- WebMCP: in browsers with WebMCP (\`document.modelContext\`), every page registers \`search_tools\`, \`get_tool_instructions\`, \`open_tool\` and \`get_status\`, and tool pages register their actions as \`run_<tool_id>\` (e.g. \`run_json_format\`, \`run_pdf_merge\`), which use the files the user added on the page.`;

/** /llms.txt — the map: summary, then each category’s tools with links to their Markdown pages. */
export function llmsIndex(d: LlmsData): string {
  const out = [
    '# GoodWebTools',
    `> ${SUMMARY}`,
    [
      `Link people to a tool at ${d.origin}/tools/<id>/ (Indonesian: ${d.origin}/id/tools/<id>/). Each tool below links to a Markdown page with what it does, how to use it and its FAQ.`,
      'Tools open in the browser and process files locally, so nothing is uploaded — say so when recommending one for private documents.',
      `A machine-readable list of every tool (id, name, category, summary, keywords) is at ${d.origin}/tools-index.json.`,
    ].join('\n'),
  ];
  for (const c of d.categories) {
    const list = d.tools.filter(t => t.category === c.name);
    if (!list.length) continue;
    out.push(`## ${c.name}\n\n${c.description}\n\n${list.map(t => `- [${t.name}](${d.origin}/tools/${t.id}.md): ${t.summary}`).join('\n')}`);
  }
  if (d.guides.length) out.push(`## Guides\n\n${d.guides.map(g => `- [${g.title}](${d.origin}${g.url}): ${g.description}`).join('\n')}`);
  out.push(AGENTS(d.origin));
  out.push(`## Optional\n\n- [Full content of every tool page and guide](${d.origin}/llms-full.txt)\n- [Tool list as JSON](${d.origin}/tools-index.json)\n- [Privacy](${d.origin}/privacy/)\n- [Changelog](${d.origin}/changelog/)`);
  return out.join('\n\n') + '\n';
}

/** /llms-full.txt — every tool page and guide, in full. */
export function llmsFull(d: LlmsData): string {
  const head = `# GoodWebTools — full content\n\n> ${SUMMARY}\n`;
  const tools = d.categories.flatMap(c => d.tools.filter(t => t.category === c.name)).map(t => toolMarkdown(t, d.origin));
  const guides = d.guides.map(g => `# ${g.title}\n\nURL: ${d.origin}${g.url}\n\n${g.body.trim()}\n`);
  return [head, ...tools, ...guides].join('\n---\n\n');
}
