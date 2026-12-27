import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error plain JS build script
import { datesFromLog, lastmodFor, toolFiles } from '../../scripts/sitemap-lastmod.mjs';
import { tools } from '@/registry/tools';

const M = '\u0001';

describe('sitemap lastmod', () => {
  it('takes the newest commit of each file', () => {
    const d = datesFromLog(`${M}c2 2026-12-02T00:00:00Z\n\nsrc/a.tsx\n${M}c1 2026-11-01T00:00:00Z\n\nsrc/a.tsx\nsrc/b.tsx\n`);
    expect(d.get('src/a.tsx')).toBe('2026-12-02T00:00:00Z');
    expect(d.get('src/b.tsx')).toBe('2026-11-01T00:00:00Z');
  });
  it('gives no date to files last seen in the first commit of a shallow clone', () => {
    const d = datesFromLog(`${M}c2 2026-12-02T00:00:00Z\n\nsrc/a.tsx\n${M}c1 2026-11-01T00:00:00Z\n\nsrc/a.tsx\nsrc/b.tsx\n`, new Set(['c1']));
    expect(d.has('src/a.tsx')).toBe(true);
    expect(d.has('src/b.tsx')).toBe(false);
  });
  it('finds the island of every tool', () => {
    const files = toolFiles(readFileSync('src/registry/tools.ts', 'utf8'));
    expect(tools.filter(t => !files.has(t.id)).map(t => t.id)).toEqual([]);
  });
  it('dates tools and guides in both languages, and no other page', () => {
    const files = new Map([['x', 'src/islands/X.tsx']]);
    const dates = new Map([['src/islands/X.tsx', 'T'], ['src/content/guides/id/g.md', 'I'], ['src/content/guides/en/g.md', 'E']]);
    const at = (p: string) => lastmodFor(p, files, dates);
    expect([at('/tools/x/'), at('/id/tools/x/'), at('/guides/g/'), at('/id/guides/g/')]).toEqual(['T', 'T', 'E', 'I']);
    expect([at('/'), at('/id/'), at('/tools/'), at('/about/'), at('/tools/unknown/')]).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });
});
