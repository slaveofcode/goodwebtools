import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tools } from './tools';
// The build script that writes public/_headers scrapes the registry source with a regex.
import { isolatedRoutes } from '../../scripts/stage-isolated-routes.mjs';

describe('stage-isolated-routes registry scrape', () => {
  const routes: string[] = isolatedRoutes(readFileSync('src/registry/tools.ts', 'utf8'));

  it('finds exactly the tools that need isolation, EN and /id/', () => {
    const want = tools.filter(t => t.needsIsolation).flatMap(t => [`${t.route}/`, `/id${t.route}/`]);
    expect(routes.sort()).toEqual(want.sort());
  });

  it('includes the Linux Terminal pages', () => {
    expect(routes).toContain('/tools/linux-terminal/');
    expect(routes).toContain('/id/tools/linux-terminal/');
  });

  it('throws when an entry stops matching the scrape', () => {
    const broken = "{ id: 'a', load: () => import('x') },\n{ id: 'b', load() { return import('y') }, needsIsolation: true }, load: () => import('z')";
    expect(() => isolatedRoutes(broken)).toThrow(/matched/);
  });
});
