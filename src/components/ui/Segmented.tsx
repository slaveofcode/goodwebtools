interface SegmentedProps<T extends string | number> {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  /** Accessible name of the group. */
  label: string;
  disabled?: boolean;
}

/** A row of buttons of which one is on: modes, tabs, presets. Wraps on narrow screens. */
export function Segmented<T extends string | number>({ value, onChange, options, label, disabled }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map(o => (
        <button
          key={o.value} type="button" aria-pressed={value === o.value} disabled={disabled} onClick={() => onChange(o.value)}
          className={`border-2 border-border px-3 py-1.5 text-sm font-bold disabled:opacity-50 ${value === o.value ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
