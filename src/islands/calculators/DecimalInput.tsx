import { useEffect, useState } from 'react';
import { parseDecimal, formatDecimal } from '@/tools/calculators/decimal.lib';
import type { Lang } from '@/i18n/config';

/** A text input for a decimal number that accepts "9,25" and "9.25" and reports a number (empty = 0). */
export function DecimalInput({ label, value, onChange, lang, suffix, hideLabel, testId }: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  lang: Lang;
  suffix?: string;
  hideLabel?: boolean;
  testId?: string;
}) {
  const [text, setText] = useState(() => formatDecimal(value, lang));
  // Follow changes from outside (reset, another recipe) without rewriting what is being typed.
  useEffect(() => {
    setText(cur => ((parseDecimal(cur, lang) ?? 0) === value ? cur : formatDecimal(value, lang)));
  }, [value, lang]);
  return (
    <label className="block min-w-0 space-y-1 text-sm">
      <span className={hideLabel ? 'sr-only' : 'block font-semibold'}>{label}</span>
      <span className="flex items-center border-2 border-border bg-muted focus-within:ring-2 focus-within:ring-accent">
        <input
          type="text" inputMode="decimal" autoComplete="off" value={text} data-testid={testId}
          onChange={e => { setText(e.target.value); onChange(parseDecimal(e.target.value, lang) ?? 0); }}
          className="w-full min-w-0 bg-transparent p-2 text-sm tabular-nums outline-none"
        />
        {suffix && <span aria-hidden="true" className="pr-2 text-sm text-muted-foreground">{suffix}</span>}
      </span>
    </label>
  );
}
