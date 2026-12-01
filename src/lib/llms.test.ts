import { describe, it, expect } from 'vitest';
import { llmsIndex, llmsFull, toolMarkdown, type LlmsTool, type LlmsGuide } from './llms';

const ORIGIN = 'https://goodwebtools.com';
const tools: LlmsTool[] = [
  {
    id: 'json-format', name: 'JSON Formatter', category: 'Dev', summary: 'Format, minify, and validate JSON',
    seo: {
      title: 'JSON Formatter — Beautify & Validate', description: 'Format JSON in your browser.', intro: 'Paste JSON to format it.',
      howTo: ['Paste your JSON.', 'Press Format.'], faqs: [{ q: 'Is my data uploaded?', a: 'No.' }],
    },
  },
  { id: 'merge-pdf', name: 'Merge PDFs', category: 'PDF', summary: 'Combine PDFs into one' },
];
const guides: LlmsGuide[] = [{ title: 'How to merge PDF files', url: '/guides/merge-pdf-files/', description: 'Step by step.', body: 'Drop the files, then merge.' }];
const categories = [{ name: 'PDF', description: 'PDF tools.' }, { name: 'Dev', description: 'Developer tools.' }];

describe('toolMarkdown', () => {
  it('describes one tool for an AI model, with its URL, steps and FAQ', () => {
    const md = toolMarkdown(tools[0], ORIGIN);
    expect(md).toContain('# JSON Formatter — Beautify & Validate');
    expect(md).toContain('URL: https://goodwebtools.com/tools/json-format/');
    expect(md).toContain('## How to use\n\n1. Paste your JSON.\n2. Press Format.');
    expect(md).toContain('### Is my data uploaded?\n\nNo.');
    expect(md).toContain('runs entirely in the browser');
  });
  it('still works for a tool without SEO copy', () => {
    expect(toolMarkdown(tools[1], ORIGIN)).toContain('# Merge PDFs\n\n> Combine PDFs into one');
  });
});

describe('llmsIndex (llms.txt)', () => {
  const txt = llmsIndex({ tools, categories, guides, origin: ORIGIN });
  it('tells browser agents about fill-in links, the status signal and WebMCP', () => {
    expect(txt).toContain('## For agents');
    expect(txt).toContain('?text2=');
    expect(txt).toContain('#gwt-agent-status');
    expect(txt).toContain('run_<tool_id>');
    expect(txt.indexOf('## For agents')).toBeLessThan(txt.indexOf('## Optional'));
  });
  it('follows the llms.txt layout: title, summary, then link sections', () => {
    expect(txt.startsWith('# GoodWebTools\n\n> ')).toBe(true);
    expect(txt).toContain('## PDF\n\nPDF tools.\n\n- [Merge PDFs](https://goodwebtools.com/tools/merge-pdf.md): Combine PDFs into one');
    expect(txt.indexOf('## PDF')).toBeLessThan(txt.indexOf('## Dev'));
    expect(txt).toContain('## Guides');
    expect(txt).toContain('- [How to merge PDF files](https://goodwebtools.com/guides/merge-pdf-files/): Step by step.');
    expect(txt).toContain('## Optional');
    expect(txt).toContain('https://goodwebtools.com/llms-full.txt');
  });
  it('says how to link to a tool and that nothing is uploaded', () => {
    expect(txt).toContain('https://goodwebtools.com/tools/<id>/');
    expect(txt).toMatch(/never uploaded|nothing is uploaded/i);
  });
});

describe('llmsFull', () => {
  it('contains every tool’s full page and the guides', () => {
    const full = llmsFull({ tools, categories, guides, origin: ORIGIN });
    expect(full).toContain('# JSON Formatter — Beautify & Validate');
    expect(full).toContain('# Merge PDFs');
    expect(full).toContain('Drop the files, then merge.');
  });
});
