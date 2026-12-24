import { formatRupiahInput } from '@/tools/calculators/money.lib';

/**
 * A whole-rupiah text input that groups thousands with dots as you type
 * ("10000000" → "10.000.000"). Keeps the formatted string; read it with parseRupiah.
 */
export function RupiahInput({ label, value, onChange, hint, testId }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  testId?: string;
}) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="block font-semibold">{label}</span>
      <span className="flex items-stretch border-2 border-border bg-muted">
        <span className="flex items-center border-r-2 border-border px-2 text-xs font-bold text-muted-foreground">Rp</span>
        <input
          value={value}
          onChange={e => onChange(formatRupiahInput(e.target.value))}
          inputMode="numeric"
          spellCheck={false}
          autoComplete="off"
          data-testid={testId}
          className="w-full min-w-0 bg-transparent p-2 text-sm tabular-nums outline-none"
        />
      </span>
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}
