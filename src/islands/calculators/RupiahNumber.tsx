import { RupiahInput } from './RupiahInput';
import { formatRupiahInput, parseRupiah } from '@/tools/calculators/money.lib';

/** RupiahInput for state kept as a number: 0 shows as an empty box. */
export function RupiahNumber({ value, onChange, ...rest }: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  hint?: string;
  testId?: string;
}) {
  return <RupiahInput {...rest} value={value ? formatRupiahInput(String(Math.round(value))) : ''} onChange={v => onChange(parseRupiah(v))} />;
}
