import { describe, it, expect } from 'vitest';
import { wmToolName, executorInputSchema, mapPageFiles, resultText, searchToolsResult } from './webmcp.lib';
import type { AgentExecutor } from '@/tools/agent/executors';

const exec = (o: Partial<AgentExecutor>): AgentExecutor => ({
  toolId: 'x', description: 'd', match: () => true, files: [], params: [], execute: async () => ({}), ...o,
});
const file = (name: string) => new File(['x'], name);

describe('wmToolName', () => {
  it('turns a tool id into a WebMCP-friendly function name', () => {
    expect(wmToolName('pdf-merge')).toBe('run_pdf_merge');
    expect(wmToolName('json-format')).toBe('run_json_format');
  });
});

describe('executorInputSchema', () => {
  it('describes the action’s parameters; those without a default are required', () => {
    const s = executorInputSchema(exec({ params: [{ key: 'text', type: 'string', label: 'JSON' }, { key: 'deg', type: 'number', label: 'Degrees', default: 90 }] }));
    expect(s).toEqual({
      type: 'object',
      properties: { text: { type: 'string', description: 'JSON' }, deg: { type: 'number', description: 'Degrees (default 90)' } },
      required: ['text'],
    });
  });
});

describe('mapPageFiles', () => {
  it('gives a multi-file action every file the user put on the page', () => {
    const files = [file('a.pdf'), file('b.pdf')];
    expect(mapPageFiles(exec({ multiFile: { key: 'pdfs', accept: '.pdf', label: 'PDFs' } }), files)).toEqual({ files: {}, fileList: files });
  });
  it('fills named file slots in order', () => {
    const files = [file('v.mp4')];
    expect(mapPageFiles(exec({ files: [{ key: 'video', accept: 'video/*', label: 'Video' }] }), files)).toEqual({ files: { video: files[0] } });
  });
  it('explains what’s missing when the user hasn’t chosen enough files', () => {
    expect(() => mapPageFiles(exec({ files: [{ key: 'video', accept: 'video/*', label: 'Video' }] }), [])).toThrow(/choose|drop/i);
  });
});

describe('resultText', () => {
  it('returns text results as they are and describes saved files', () => {
    expect(resultText({ text: '{\n  "a": 1\n}' })).toBe('{\n  "a": 1\n}');
    expect(resultText({ text: 'merged 2 PDFs', filename: 'merged.pdf', blob: new Blob(['abc']) }, true)).toBe('merged 2 PDFs. Saved merged.pdf (3 bytes) to the user’s downloads.');
  });
});

describe('searchToolsResult', () => {
  it('finds tools for a request, with their page URLs', () => {
    const r = searchToolsResult('merge pdf files', 3, 'https://goodwebtools.com');
    expect(r[0]).toMatchObject({ id: 'pdf-merge', url: 'https://goodwebtools.com/tools/pdf-merge/' });
    expect(r.length).toBeLessThanOrEqual(3);
    expect(r[0].summary).toBeTruthy();
  });
  it('search_tools prefers the tool named for the task when matches tie', () => {
    expect(searchToolsResult('compress pdf', 3, '')[0].id).toBe('pdf-compress');
    expect(searchToolsResult('merge pdf files', 3, '')[0].id).toBe('pdf-merge');
  });
});
