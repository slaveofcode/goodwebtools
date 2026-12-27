import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { peekDroppedFiles } from '@/services/handoff';
import { DROP_HASH } from '@/services/drop-handoff';
import { t } from '@/i18n/ui';
import type { Lang } from '@/i18n/config';

export interface ActionView { tool: string; href: string; label: string; summary: string; takesFile: boolean }
export interface GroupView { id: string; title: string; actions: ActionView[] }

interface Props {
  slug: string;
  lang: Lang;
  groups: GroupView[];
  allToolsHref: string;
}

type Drop = { names: string[]; slug: string | null };

const norm = (s: string) => s.toLowerCase().normalize('NFKD');

function ActionLink({ a, withDrop, dim }: { a: ActionView; withDrop: boolean; dim?: boolean }) {
  return (
    <a
      href={withDrop ? a.href + DROP_HASH : a.href}
      data-testid="object-action"
      data-tool={a.tool}
      data-takes-file={a.takesFile ? '' : undefined}
      // A dropped file needs a real page load so the tool page can pick it up.
      {...(withDrop ? { 'data-astro-reload': '' } : {})}
      className={`block border-2 px-3 py-2 press-brutal ${dim ? 'border-dashed border-border bg-muted text-muted-foreground' : 'border-border bg-background shadow-brutal-sm'}`}
    >
      <span className="block font-bold">{a.label}</span>
      <span className="block text-xs text-muted-foreground">{a.summary}</span>
    </a>
  );
}

/**
 * The actions on an object page (/pdf, /image…), grouped in plain words. Server-
 * rendered as plain links; on the client it adds a filter box and, when a file was
 * dropped on the homepage, a "Got report.pdf" banner and sends that file along.
 */
export default function ObjectActions({ slug, lang, groups, allToolsHref }: Props) {
  const [query, setQuery] = useState('');
  const [drop, setDrop] = useState<Drop | null>(null);

  useEffect(() => {
    let live = true;
    const check = () => void peekDroppedFiles().then(d => { if (live) setDrop(d && d.slug === slug ? d : null); });
    check();
    // Back from the tool restores this page from the back/forward cache with the old
    // state; the file may have been used since, so look again.
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) check(); };
    window.addEventListener('pageshow', onShow);
    return () => { live = false; window.removeEventListener('pageshow', onShow); };
  }, [slug]);

  const q = norm(query.trim());
  const matches = (a: ActionView) => !q || norm(`${a.label} ${a.summary}`).includes(q);

  // With a dropped file, the actions that can't take it move to their own section.
  const { main, other } = useMemo(() => {
    if (!drop) return { main: groups, other: [] as ActionView[] };
    return {
      main: groups.map(g => ({ ...g, actions: g.actions.filter(a => a.takesFile) })).filter(g => g.actions.length),
      other: groups.flatMap(g => g.actions.filter(a => !a.takesFile)),
    };
  }, [groups, drop]);

  const anyVisible = main.some(g => g.actions.some(matches)) || other.some(matches);

  return (
    <div>
      {drop && (
        <p data-testid="drop-banner" role="status" className="mb-4 border-2 border-border bg-accent px-3 py-2 font-bold text-accent-foreground shadow-brutal-sm">
          {drop.names.length > 1
            ? t(lang, 'object.gotMany', { name: drop.names[0], n: drop.names.length - 1 })
            : t(lang, 'object.got', { name: drop.names[0] })}
        </p>
      )}

      <label className="mb-6 flex max-w-md items-center gap-2 border-2 border-border bg-muted px-3 py-2">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">{t(lang, 'object.filter')}</span>
        <input
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={t(lang, 'object.filter')}
          className="w-full bg-transparent text-sm outline-none"
        />
      </label>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {main.map(g => {
          const visible = g.actions.filter(matches);
          if (!visible.length) return null;
          return (
            <section key={g.id} aria-labelledby={`grp-${g.id}`}>
              <h2 id={`grp-${g.id}`} className="mb-2 text-sm font-bold uppercase tracking-wide">{g.title}</h2>
              <ul className="flex flex-col gap-2">
                {visible.map(a => <li key={a.tool}><ActionLink a={a} withDrop={!!drop} /></li>)}
              </ul>
            </section>
          );
        })}
      </div>

      {other.some(matches) && (
        <section className="mt-8" aria-labelledby="grp-other-file">
          <h2 id="grp-other-file" className="mb-2 text-sm font-bold uppercase tracking-wide text-muted-foreground">{t(lang, 'object.otherFile')}</h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {other.filter(matches).map(a => <li key={a.tool}><ActionLink a={a} withDrop={false} dim /></li>)}
          </ul>
        </section>
      )}

      {!anyVisible && <p className="text-muted-foreground">{t(lang, 'object.noMatch')}</p>}

      <p className="mt-10">
        <a href={allToolsHref} className="font-bold underline underline-offset-2">{t(lang, 'object.notHere')} →</a>
      </p>
    </div>
  );
}
