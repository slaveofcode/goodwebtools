import { formatMath } from '@/tools/calculators/mathnum.lib';
import type { Matrix } from '@/tools/calculators/matrix.lib';
import { ratText, toNumber, type Rat } from '@/tools/calculators/rational.lib';
import type { Lang } from '@/i18n/config';
import { MathText } from './MathParts';

export const showRat = (x: Rat, lang: Lang, decimals: boolean) => (decimals ? formatMath(toNumber(x), lang, 8) : ratText(x));

/** A matrix in square brackets. `bar` draws the line of an augmented matrix before that column. */
export function MatrixView({ matrix, lang, decimals = false, bar, testId, label }: { matrix: Matrix; lang: Lang; decimals?: boolean; bar?: number; testId?: string; label?: string }) {
  const edge = 'w-2 self-stretch border-y-2 border-current';
  return (
    <div className="max-w-full overflow-x-auto py-1">
      <div className="inline-flex items-center">
        <span aria-hidden="true" className={`${edge} border-l-2`} />
        <table data-testid={testId} aria-label={label} className="text-right font-bold tabular-nums">
          <tbody>{matrix.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j} className={`px-2 py-1 ${bar === j ? 'border-l-2 border-dashed border-current' : ''}`}><MathText>{showRat(x, lang, decimals)}</MathText></td>)}</tr>)}</tbody>
        </table>
        <span aria-hidden="true" className={`${edge} border-r-2`} />
      </div>
    </div>
  );
}
