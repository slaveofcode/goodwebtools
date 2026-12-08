/**
 * Writes worker/isolated-routes.json: the EN and /id/ page paths of every tool
 * with `needsIsolation: true` (Linux-engine tools need cross-origin isolation for
 * SharedArrayBuffer). The Worker (worker/index.js) and the dev server
 * (astro.config.mjs) read it to add COOP/COEP headers. Reads the registry source
 * the same way make-tool-icons.mjs does. Run from prebuild/predev.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const SRC = 'src/registry/tools.ts';
const OUT = 'worker/isolated-routes.json';

export function isolatedRoutes(source) {
  const re = /\{\s*id:\s*'([^']+)'[\s\S]*?load:\s*\(\)\s*=>\s*import\('[^']+'\)[^}]*\}/g;
  const routes = [];
  let m;
  while ((m = re.exec(source))) {
    if (!/needsIsolation:\s*true/.test(m[0])) continue;
    const route = (m[0].match(/route:\s*'([^']+)'/) || [])[1] || `/tools/${m[1]}`;
    const en = route.replace(/\/+$/, '') + '/';
    routes.push(en, '/id' + en);
  }
  return routes;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const routes = isolatedRoutes(readFileSync(SRC, 'utf8'));
  writeFileSync(OUT, JSON.stringify(routes, null, 2) + '\n');
  console.log(`stage-isolated-routes: ${routes.length} route(s) -> ${OUT}`);
}
