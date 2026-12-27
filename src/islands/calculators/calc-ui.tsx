import type { ReactNode } from 'react';

/** Small form and result pieces shared by the work, tax and home-cost calculators. */
const box = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm';

export function Section({ title, children, testId }: { title: string; children: ReactNode; testId?: string }) {
  return <section className="min-w-0 space-y-3" data-testid={testId}><h2 className="text-lg font-bold">{title}</h2>{children}</section>;
}

export function SelectInput<T extends string>({ label, value, onChange, options, hint, testId }: {
  label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; hint?: string; testId?: string;
}) {
  return (
    <label className="block min-w-0 space-y-1 text-sm"><span className="block font-semibold">{label}</span>
      <select value={value} onChange={e => onChange(e.target.value as T)} className={box} data-testid={testId}>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function DateInput({ label, value, onChange, hint, testId }: { label: string; value: string; onChange: (v: string) => void; hint?: string; testId?: string }) {
  return (
    <label className="block min-w-0 space-y-1 text-sm"><span className="block font-semibold">{label}</span>
      <input type="date" value={value} onChange={e => onChange(e.target.value)} className={box} data-testid={testId} />
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function TextField({ label, value, onChange, placeholder, hideLabel }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; hideLabel?: boolean }) {
  return (
    <label className="block min-w-0 space-y-1 text-sm"><span className={hideLabel ? 'sr-only' : 'block font-semibold'}>{label}</span>
      <input type="text" value={value} maxLength={60} placeholder={placeholder} autoComplete="off" onChange={e => onChange(e.target.value)} className={box} />
    </label>
  );
}

export function CheckInput({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-accent" /><span>{label}</span>
    </label>
  );
}

/** A row of buttons that switches between modes. */
export function Tabs<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(o => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={`border-2 border-border px-3 py-2 text-sm font-bold ${value === o.value ? 'bg-accent text-accent-foreground shadow-brutal-sm' : 'bg-muted'}`}>{o.label}</button>
      ))}
    </div>
  );
}

export function Row({ k, v, strong, muted, sub }: { k: ReactNode; v: ReactNode; strong?: boolean; muted?: boolean; sub?: ReactNode }) {
  return (
    <div className={`flex justify-between gap-3 text-sm ${strong ? 'font-bold' : ''} ${muted ? 'text-muted-foreground' : ''}`}>
      <dt className="min-w-0">{k}{sub && <span className="block text-xs font-normal text-muted-foreground">{sub}</span>}</dt>
      <dd className="shrink-0 whitespace-nowrap text-right tabular-nums">{v}</dd>
    </div>
  );
}

export function Result({ label, value, sub, testId }: { label: string; value: ReactNode; sub?: ReactNode; testId?: string }) {
  return (
    <div data-testid={testId} className="border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
      <div className="text-xs font-bold uppercase tracking-wide">{label}</div>
      <div className="break-words text-3xl font-black tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-sm">{sub}</div>}
    </div>
  );
}

export function Notice({ children, testId }: { children: ReactNode; testId?: string }) {
  return <p data-testid={testId} className="border-2 border-border bg-yellow-300 p-3 text-sm font-medium text-black">{children}</p>;
}

export function Sources({ label, items }: { label: string; items: [string, string][] }) {
  return (
    <p className="text-xs text-muted-foreground">{label}{' '}
      {items.map(([name, url], i) => <span key={url}>{i > 0 && ' · '}<a href={url} target="_blank" rel="noopener noreferrer" className="underline">{name}</a></span>)}
    </p>
  );
}
