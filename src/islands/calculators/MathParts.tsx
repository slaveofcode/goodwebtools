import type { ReactNode } from 'react';

/** Text with every "3/4" drawn as a stacked fraction and "2^3" with a raised power. The text content stays the same. */
export function MathText({ children }: { children: string }) {
  return (
    <>
      {children.split(/(-?\d+\/-?\d+|\^-?\d+)/).map((part, i) => {
        if (i % 2 === 0) return part;
        if (part.startsWith('^')) return <sup key={i}><span className="sr-only">^</span>{part.slice(1)}</sup>;
        const [n, d] = part.split('/'), minus = n.startsWith('-');
        return (
          <span key={i} className="whitespace-nowrap">
            {minus && '-'}
            <span className="mx-0.5 inline-flex flex-col items-center align-middle text-[0.85em] leading-tight">
              <span className="px-0.5">{minus ? n.slice(1) : n}</span>
              <span className="sr-only">/</span>
              <span className="border-t-2 border-current px-0.5">{d}</span>
            </span>
          </span>
        );
      })}
    </>
  );
}

/** A numbered list of worked steps: a sentence and the line of maths it explains. */
export function StepList({ title, steps, testId = 'steps' }: { title: string; steps: { note: string; math: ReactNode }[]; testId?: string }) {
  if (!steps.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-black uppercase tracking-wide">{title}</h2>
      <ol data-testid={testId} className="space-y-2">
        {steps.map((s, i) => (
          <li key={i} className="min-w-0 border-2 border-border p-3 text-sm">
            <p className="text-muted-foreground"><span className="font-bold text-foreground">{i + 1}.</span> {s.note}</p>
            <div className="overflow-x-auto py-1 text-base font-bold tabular-nums">{typeof s.math === 'string' ? <MathText>{s.math}</MathText> : s.math}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function TabBar<K extends string>({ tabs, value, onChange, label }: { tabs: readonly { id: K; name: string }[]; value: K; onChange: (k: K) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1">
      {tabs.map(x => (
        <button key={x.id} role="tab" aria-selected={value === x.id} onClick={() => onChange(x.id)}
          className={`border-2 border-border px-3 py-1.5 text-sm font-medium ${value === x.id ? 'bg-accent text-accent-foreground shadow-brutal' : 'hover:shadow-brutal'}`}>
          {x.name}
        </button>
      ))}
    </div>
  );
}

/** The big answer box. */
export function ResultBox({ title, children, testId = 'result' }: { title: string; children: ReactNode; testId?: string }) {
  return (
    <div className="border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
      <div className="text-xs font-bold uppercase tracking-wide">{title}</div>
      <div data-testid={testId} aria-live="polite" className="overflow-x-auto py-1 text-3xl font-black tabular-nums">{children}</div>
    </div>
  );
}

export const fieldCls = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm tabular-nums';
export const selectCls = 'w-full min-w-0 border-2 border-border bg-background px-2 py-2 text-sm';
