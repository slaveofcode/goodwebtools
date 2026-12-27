/**
 * Real "last changed" dates for the sitemap, from git: a tool page dates from the last
 * commit to its island, a guide from the last commit to its Markdown file. Search engines
 * stop trusting lastmod when it is just the build time, so a page whose date is not
 * known (hub pages, or a file older than a shallow clone reaches) gets none.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const MARK = '\u0001';

/** `git log --format=<MARK>%H %cI --name-only` → newest date per file, ignoring `cutOff` commits. */
export function datesFromLog(log, cutOff = new Set()) {
  const dates = new Map();
  const unknown = new Set();
  for (const block of log.split(MARK).slice(1)) {
    const [head, ...files] = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const [sha, date] = head.split(' ');
    for (const f of files) {
      if (dates.has(f) || unknown.has(f)) continue;
      // The oldest commit of a shallow clone seems to add every file: that date means nothing.
      if (cutOff.has(sha)) unknown.add(f); else dates.set(f, date);
    }
  }
  return dates;
}

/** Tool id → island file, read from the registry source. */
export function toolFiles(registry) {
  const files = new Map();
  for (const m of registry.matchAll(/^ {4}id: ['"]([\w-]+)['"][\s\S]*?import\(['"]@\/([^'"]+)['"]\)/gm)) files.set(m[1], `src/${m[2]}.tsx`);
  return files;
}

/** Page path (with or without /id) → ISO date, or undefined. */
export function lastmodFor(path, tools, dates) {
  const p = path.replace(/^\/id(?=\/)/, '');
  const tool = /^\/tools\/([\w-]+)\/$/.exec(p);
  if (tool) return dates.get(tools.get(tool[1]));
  const guide = /^\/guides\/([\w-]+)\/$/.exec(p);
  if (guide) return dates.get(`src/content/guides/${path.startsWith('/id/') ? 'id' : 'en'}/${guide[1]}.md`);
  return undefined;
}

export function loadLastmod() {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 60_000, stdio: ['ignore', 'pipe', 'ignore'] });
  let dates = new Map();
  try {
    // Deploy builds clone only the newest commits; get the rest of the history if we can.
    if (process.env.WORKERS_CI === '1' && git('rev-parse', '--is-shallow-repository').trim() === 'true') {
      try { git('fetch', '--unshallow', '--filter=blob:none', '--quiet'); } catch { /* use what is there */ }
    }
    const shallow = git('rev-parse', '--git-path', 'shallow').trim();
    const cutOff = new Set(existsSync(shallow) ? readFileSync(shallow, 'utf8').split('\n').filter(Boolean) : []);
    dates = datesFromLog(git('log', `--format=${MARK}%H %cI`, '--name-only', '--', 'src/islands', 'src/content/guides'), cutOff);
  } catch { /* no git: no dates */ }
  const tools = toolFiles(readFileSync(new URL('../src/registry/tools.ts', import.meta.url), 'utf8'));
  return (url) => lastmodFor(new URL(url).pathname, tools, dates);
}
