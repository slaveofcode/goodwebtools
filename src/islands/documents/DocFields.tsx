import { useId, type ReactNode } from 'react';

/** Small labelled inputs shared by the document makers. */
export const fieldBox = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-accent';
export const iconButton = 'inline-flex h-9 w-9 shrink-0 items-center justify-center border-2 border-border bg-muted hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-40';

/** "{n} names" with values put in. */
export const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (all, k: string) => (k in v ? String(v[k]) : all));

export function TextField({ label, value, onChange, type = 'text', placeholder, hint, list, testId, className = '' }: {
  label: string; value: string; onChange: (v: string) => void; type?: 'text' | 'date' | 'time' | 'url' | 'month'; placeholder?: string; hint?: string; list?: string[]; testId?: string; className?: string;
}) {
  const id = useId();
  return (
    <div className={`min-w-0 space-y-1 text-sm ${className}`}>
      <label htmlFor={id} className="block font-semibold">{label}</label>
      <input id={id} type={type} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} className={fieldBox} data-testid={testId} autoComplete="off" list={list ? `${id}-l` : undefined} aria-describedby={hint ? `${id}-h` : undefined} />
      {list && <datalist id={`${id}-l`}>{list.map(x => <option key={x} value={x} />)}</datalist>}
      {hint && <p id={`${id}-h`} className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function AreaField({ label, value, onChange, rows = 3, placeholder, hint, testId }: {
  label: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; hint?: string; testId?: string;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1 text-sm">
      <label htmlFor={id} className="block font-semibold">{label}</label>
      <textarea id={id} rows={rows} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} className={`${fieldBox} resize-y`} data-testid={testId} aria-describedby={hint ? `${id}-h` : undefined} />
      {hint && <p id={`${id}-h`} className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function SelectField<T extends string>({ label, value, onChange, options, hideLabel, testId }: {
  label: string; value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; hideLabel?: boolean; testId?: string;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1 text-sm">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'block font-semibold'}>{label}</label>
      <select id={id} value={value} onChange={e => onChange(e.target.value as T)} className={fieldBox} data-testid={testId}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}

export function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-9 items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="h-4 w-4 shrink-0 accent-accent" />
      {label}
    </label>
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block min-w-0 space-y-1 text-sm">
      <span className="block font-semibold">{label}</span>
      <input type="color" value={value} onChange={e => onChange(e.target.value)} className="h-10 w-full cursor-pointer border-2 border-border bg-muted p-1" />
    </label>
  );
}

/** A set of choices shown as pressed/unpressed buttons. */
export function Choice<T extends string>({ label, value, onChange, options, testId }: {
  label: string; value: T; onChange: (v: T) => void; options: readonly (readonly [T, ReactNode])[]; testId?: string;
}) {
  return (
    <div role="group" aria-label={label} className="min-w-0 space-y-1 text-sm" data-testid={testId}>
      <span className="block font-semibold">{label}</span>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
            className={`min-h-9 border-2 border-border px-3 py-1.5 text-sm font-semibold ${v === value ? 'bg-accent text-accent-foreground' : 'bg-muted hover:bg-accent/20'}`}>{l}</button>
        ))}
      </div>
    </div>
  );
}

export function Section({ title, children, open = true, testId }: { title: string; children: ReactNode; open?: boolean; testId?: string }) {
  return (
    <details open={open} className="border-2 border-border p-3" data-testid={testId}>
      <summary className="cursor-pointer text-sm font-bold uppercase tracking-wide">{title}</summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  );
}
