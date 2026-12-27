import { useEffect, useState, type ReactNode } from 'react';
import { DecimalInput } from './DecimalInput';
import type { Lang } from '@/i18n/config';

/** Small building blocks shared by the health and time calculators. */

export const fieldClass = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm tabular-nums';

/** The device's date as YYYY-MM-DD. */
export function isoOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Today's date, or '' until the page runs in the browser (the HTML is built on another day). */
export function useToday(): string {
  const [today, setToday] = useState('');
  useEffect(() => setToday(isoOf(new Date())), []);
  return today;
}

/** "Thu, 8 Oct 2026" / "Kam, 8 Okt 2026". */
export function longDate(iso: string, lang: Lang, year = true): string {
  return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

export function num(n: number, lang: Lang, digits = 1): string {
  return n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: digits });
}

/** A row of buttons where one is on. */
export function Choice<T extends string>({ label, options, value, onChange }: {
  label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(o => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)} aria-pressed={value === o.id}
          className={`border-2 border-border px-3 py-1.5 text-sm font-bold ${value === o.id ? 'bg-accent text-accent-foreground shadow-brutal-sm' : 'bg-background'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1 text-sm">
      <span className="block font-semibold">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function Stat({ label, value, sub, strong, testId }: { label: string; value: ReactNode; sub?: ReactNode; strong?: boolean; testId?: string }) {
  return (
    <div data-testid={testId} className={`min-w-0 border-2 border-border p-4 shadow-brutal ${strong ? 'bg-lime-200 text-black dark:bg-lime-900/40 dark:text-white' : 'bg-muted'}`}>
      <div className="text-xs font-bold uppercase tracking-wide">{label}</div>
      <div className="break-words text-2xl font-black tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-xs opacity-80">{sub}</div>}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-sm font-black uppercase tracking-wide">{children}</h2>;
}

/** "This is no medical advice" and similar notes that must not be missed. */
export function Caution({ children, testId }: { children: ReactNode; testId?: string }) {
  return <p data-testid={testId} className="border-2 border-border bg-yellow-300 p-3 text-sm text-black">{children}</p>;
}

export function Sources({ lang, checked, items }: { lang: Lang; checked: string; items: { name: string; url?: string }[] }) {
  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      <p className="font-bold">{lang === 'id' ? `Sumber (dicek ${checked})` : `Sources (checked ${checked})`}</p>
      <ul className="list-inside list-disc space-y-0.5">
        {items.map(s => <li key={s.name}>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">{s.name}</a> : s.name}</li>)}
      </ul>
    </div>
  );
}

export type Units = 'metric' | 'imperial';

export function UnitChoice({ lang, value, onChange }: { lang: Lang; value: Units; onChange: (u: Units) => void }) {
  return <Choice label={lang === 'id' ? 'Satuan' : 'Units'} value={value} onChange={onChange}
    options={[{ id: 'metric', label: lang === 'id' ? 'Metrik (cm, kg)' : 'Metric (cm, kg)' }, { id: 'imperial', label: lang === 'id' ? 'Imperial (in, lb)' : 'Imperial (in, lb)' }]} />;
}

// Values are kept in cm and kg; two decimals are enough to show them in inches or pounds.
const shown = (n: number) => Math.round(n * 100) / 100;
const CM = 2.54, KG = 0.45359237;

export function LengthInput({ label, cm, onChange, units, lang }: { label: string; cm: number; onChange: (cm: number) => void; units: Units; lang: Lang }) {
  return units === 'metric'
    ? <DecimalInput key="cm" label={label} value={cm} onChange={onChange} lang={lang} suffix="cm" />
    : <DecimalInput key="in" label={label} value={shown(cm / CM)} onChange={n => onChange(n * CM)} lang={lang} suffix="in" />;
}

export function WeightInput({ label, kg, onChange, units, lang }: { label: string; kg: number; onChange: (kg: number) => void; units: Units; lang: Lang }) {
  return units === 'metric'
    ? <DecimalInput key="kg" label={label} value={shown(kg)} onChange={onChange} lang={lang} suffix="kg" />
    : <DecimalInput key="lb" label={label} value={shown(kg / KG)} onChange={n => onChange(n * KG)} lang={lang} suffix="lb" />;
}

export function HeightInput({ label, cm, onChange, units, lang }: { label: string; cm: number; onChange: (cm: number) => void; units: Units; lang: Lang }) {
  if (units === 'metric') return <LengthInput label={label} cm={cm} onChange={onChange} units={units} lang={lang} />;
  const total = shown(cm / CM), ft = Math.floor(total / 12), inch = shown(total - ft * 12);
  return (
    <div className="grid grid-cols-2 gap-2">
      <DecimalInput label={`${label} (ft)`} value={ft} onChange={n => onChange((Math.floor(n) * 12 + inch) * CM)} lang={lang} />
      <DecimalInput label={`${label} (in)`} value={inch} onChange={n => onChange((ft * 12 + Math.min(n, 11.99)) * CM)} lang={lang} />
    </div>
  );
}
