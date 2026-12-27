import { useMemo, useState, type ClipboardEvent, type ReactNode } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { determinant, eliminate, inverse, matAdd, matMul, matPow, matScale, matSub, matText, parseGrid, transpose, MAX_SIZE, type Matrix } from '@/tools/calculators/matrix.lib';
import { parseRat, ratText, ZERO, type Rat } from '@/tools/calculators/rational.lib';
import type { Lang } from '@/i18n/config';
import { MathText, ResultBox, StepList, fieldCls, selectCls } from './MathParts';
import { MatrixView, showRat } from './MatrixView';

const OPS = ['mul', 'add', 'sub', 'det', 'inv', 'rref', 'rank', 'transpose', 'scale', 'pow'] as const;
type OpId = (typeof OPS)[number];
const TWO = new Set<OpId>(['mul', 'add', 'sub']);

const TR = {
  en: {
    intro: 'Fill in the matrices and pick an operation. Entries can be whole numbers, decimals or fractions such as 3/4, and results stay exact.',
    op: 'Operation', ops: { mul: 'A × B', add: 'A + B', sub: 'A − B', det: 'Determinant of A', inv: 'Inverse of A (A⁻¹)', rref: 'Row reduce A (RREF)', rank: 'Rank of A', transpose: 'Transpose of A (Aᵀ)', scale: 'k × A', pow: 'Power of A (Aⁿ)' } as Record<OpId, string>,
    matrix: (n: string) => `Matrix ${n}`, rows: (n: string) => `Rows of ${n}`, cols: (n: string) => `Columns of ${n}`, cell: (n: string, r: number, c: number) => `${n} row ${r} column ${c}`, paste: 'Empty cells count as 0. You can paste a block copied from a spreadsheet into any cell.',
    k: 'Number k', n: 'Power n (−20 to 20)', result: 'Result', steps: 'Step by step', decimals: 'Show decimals', copy: 'Copy result', use: 'Use as A', swap: 'Swap A and B', clear: 'Clear',
    badCell: (s: string) => `Not a number: ${s}`, sizeAdd: 'A and B must have the same number of rows and columns.', sizeMul: (a: number, b: number) => `A has ${a} columns but B has ${b} rows. To multiply, these must be equal.`, square: 'This needs a square matrix, with as many rows as columns.',
    singular: 'A has no inverse, because its determinant is 0.', badK: 'Type a number for k.', badN: 'Type a whole number from −20 to 20.', rankNote: 'Reduce the matrix to row echelon form and count the rows that are not all zero.', invNote: 'Write the identity matrix next to A and reduce until A becomes the identity. The right half is then the inverse.',
    done: 'The matrix is already in reduced form.', mulNote: (r: number, c: number) => `Row ${r} of A times column ${c} of B.`, rowNote: 'R1 is row 1, R2 is row 2, and so on.',
  },
  id: {
    intro: 'Isi matriksnya dan pilih operasi. Isinya boleh bilangan bulat, desimal, atau pecahan seperti 3/4, dan hasilnya tetap tepat.',
    op: 'Operasi', ops: { mul: 'A × B', add: 'A + B', sub: 'A − B', det: 'Determinan A', inv: 'Invers A (A⁻¹)', rref: 'Eliminasi baris A (RREF)', rank: 'Rank A', transpose: 'Transpos A (Aᵀ)', scale: 'k × A', pow: 'Pangkat A (Aⁿ)' } as Record<OpId, string>,
    matrix: (n: string) => `Matriks ${n}`, rows: (n: string) => `Baris ${n}`, cols: (n: string) => `Kolom ${n}`, cell: (n: string, r: number, c: number) => `${n} baris ${r} kolom ${c}`, paste: 'Sel kosong dihitung 0. Blok yang disalin dari spreadsheet bisa ditempel ke sel mana pun.',
    k: 'Bilangan k', n: 'Pangkat n (−20 sampai 20)', result: 'Hasil', steps: 'Langkah pengerjaan', decimals: 'Tampilkan desimal', copy: 'Salin hasil', use: 'Pakai sebagai A', swap: 'Tukar A dan B', clear: 'Kosongkan',
    badCell: (s: string) => `Bukan angka: ${s}`, sizeAdd: 'Jumlah baris dan kolom A dan B harus sama.', sizeMul: (a: number, b: number) => `A punya ${a} kolom tetapi B punya ${b} baris. Untuk dikalikan, keduanya harus sama.`, square: 'Operasi ini perlu matriks persegi, yaitu jumlah baris sama dengan jumlah kolom.',
    singular: 'A tidak punya invers karena determinannya 0.', badK: 'Ketik angka untuk k.', badN: 'Ketik bilangan bulat dari −20 sampai 20.', rankNote: 'Ubah matriks ke bentuk eselon baris, lalu hitung baris yang tidak semuanya nol.', invNote: 'Tulis matriks identitas di samping A, lalu lakukan operasi baris sampai A menjadi identitas. Bagian kanannya adalah invers.',
    done: 'Matriks ini sudah dalam bentuk tereduksi.', mulNote: (r: number, c: number) => `Baris ${r} dari A dikali kolom ${c} dari B.`, rowNote: 'B1 adalah baris 1, B2 baris 2, dan seterusnya.',
  },
};

interface Grid { rows: number; cols: number; cells: string[][] }
const blank = () => Array.from({ length: MAX_SIZE }, () => Array<string>(MAX_SIZE).fill(''));
const make = (v: string[][]): Grid => { const cells = blank(); v.forEach((r, i) => r.forEach((x, j) => { cells[i][j] = x; })); return { rows: v.length, cols: v[0].length, cells }; };
type Out = { error: string } | { matrix?: Matrix; bar?: number; value?: Rat; steps: { note: string; math: ReactNode }[]; note?: string };

export default function MatrixCalculator({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en', t = TR[L];
  const [A, setA] = useState<Grid>(() => make([['2', '1', '-1'], ['-3', '-1', '2'], ['-2', '1', '2']]));
  const [B, setB] = useState<Grid>(() => make([['1', '0', '2'], ['0', '1', '1'], ['3', '1', '0']]));
  const [op, setOp] = useState<OpId>('mul');
  const [k, setK] = useState('2');
  const [n, setN] = useState('2');
  const [decimals, setDecimals] = useState(false);

  const read = (g: Grid, name: string) => {
    const bad: string[] = [];
    const m: Matrix = g.cells.slice(0, g.rows).map((r, i) => r.slice(0, g.cols).map((x, j) => { const v = x.trim() ? parseRat(x, L) : ZERO; if (!v) bad.push(`${t.cell(name, i + 1, j + 1)} (“${x}”)`); return v ?? ZERO; }));
    return { m, bad };
  };

  const out: Out = useMemo(() => {
    const a = read(A, 'A'), b = TWO.has(op) ? read(B, 'B') : null, bad = [...a.bad, ...(b?.bad ?? [])];
    if (bad.length) return { error: t.badCell(bad.slice(0, 4).join(', ')) };
    const view = (m: Matrix, bar?: number) => <MatrixView matrix={m} lang={L} decimals={decimals} bar={bar} />;
    if (b && op !== 'mul') {
      if (A.rows !== B.rows || A.cols !== B.cols) return { error: t.sizeAdd };
      return { matrix: op === 'add' ? matAdd(a.m, b.m) : matSub(a.m, b.m), steps: [] };
    }
    if (b) {
      if (A.cols !== B.rows) return { error: t.sizeMul(A.cols, B.rows) };
      const m = matMul(a.m, b.m), par = (x: Rat) => (x.n < 0n ? `(${ratText(x)})` : ratText(x));
      return { matrix: m, steps: m.length * m[0].length > 16 ? [] : m.flatMap((r, i) => r.map((x, j) => ({ note: t.mulNote(i + 1, j + 1), math: `${a.m[i].map((v, q) => `${par(v)} × ${par(b.m[q][j])}`).join(' + ')} = ${ratText(x)}` }))) };
    }
    if (op === 'transpose') return { matrix: transpose(a.m), steps: [] };
    if (op === 'scale') { const v = parseRat(k, L); return v ? { matrix: matScale(a.m, v), steps: [] } : { error: t.badK }; }
    if (op === 'rref' || op === 'rank') {
      const r = eliminate(a.m, L), steps = r.steps.map(s => ({ note: s.note, math: view(s.matrix) }));
      return op === 'rref' ? { matrix: r.matrix, steps, note: steps.length ? t.rowNote : t.done } : { value: { n: BigInt(r.rank), d: 1n }, steps, note: `${t.rankNote} ${t.rowNote}` };
    }
    if (A.rows !== A.cols) return { error: t.square };
    if (op === 'det') { const d = determinant(a.m, L); return { value: d.value, steps: d.steps.map(s => ({ note: s.note, math: s.matrix ? view(s.matrix) : s.math })) }; }
    if (op === 'pow') {
      const e = /^[-−]?\d{1,2}$/.test(n.trim()) ? Number(n.trim().replace('−', '-')) : NaN;
      if (!(Math.abs(e) <= 20)) return { error: t.badN };
      try { return { matrix: matPow(a.m, e), steps: [] }; } catch { return { error: t.singular }; }
    }
    const inv = inverse(a.m, L);
    return inv ? { matrix: inv.matrix, steps: inv.steps.map(s => ({ note: s.note, math: view(s.matrix, A.cols) })), note: `${t.invNote} ${t.rowNote}` } : { error: t.singular };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `read` and `t` only change with L
  }, [A, B, op, k, n, decimals, L]);

  const grid = (g: Grid, set: (g: Grid) => void, name: string) => {
    const paste = (e: ClipboardEvent, i: number, j: number) => {
      const block = parseGrid(e.clipboardData.getData('text'));
      if (!block) return;
      e.preventDefault();
      const cells = g.cells.map(r => [...r]);
      block.forEach((r, y) => r.forEach((x, q) => { if (i + y < MAX_SIZE && j + q < MAX_SIZE) cells[i + y][j + q] = x; }));
      set({ rows: Math.min(MAX_SIZE, Math.max(g.rows, i + block.length)), cols: Math.min(MAX_SIZE, Math.max(g.cols, j + Math.max(...block.map(r => r.length)))), cells });
    };
    const size = (v: number, on: (n: number) => void, label: string) => <select aria-label={label} value={v} onChange={e => on(Number(e.target.value))} className="border-2 border-border bg-background px-1 py-1">{Array.from({ length: MAX_SIZE }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>;
    return (
      <section className="min-w-0 space-y-2">
        <div className="flex items-center gap-2 text-sm">
          <h2 className="mr-auto font-black uppercase tracking-wide">{t.matrix(name)}</h2>
          {size(g.rows, rows => set({ ...g, rows }), t.rows(name))} × {size(g.cols, cols => set({ ...g, cols }), t.cols(name))}
          <button onClick={() => set({ ...g, cells: blank() })} className="text-xs font-semibold underline">{t.clear}</button>
        </div>
        <div className="overflow-x-auto pb-1">
          <div data-testid={`grid-${name}`} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${g.cols}, minmax(3.25rem, 6rem))` }}>
            {Array.from({ length: g.rows * g.cols }, (_, q) => {
              const i = Math.floor(q / g.cols), j = q % g.cols;
              return <input key={`${i}-${j}`} aria-label={t.cell(name, i + 1, j + 1)} value={g.cells[i][j]} placeholder="0" autoComplete="off" onPaste={e => paste(e, i, j)}
                onChange={e => set({ ...g, cells: g.cells.map((r, y) => (y === i ? r.map((x, z) => (z === j ? e.target.value : x)) : r)) })} className={`${fieldCls} text-center`} />;
            })}
          </div>
        </div>
      </section>
    );
  };

  const field = (label: string, v: string, set: (s: string) => void) => <label className="block max-w-xs space-y-1 text-sm"><span className="block font-semibold">{label}</span><input value={v} onChange={e => set(e.target.value)} autoComplete="off" className={fieldCls} /></label>;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <label className="block max-w-xs space-y-1 text-sm"><span className="block font-semibold">{t.op}</span>
        <select value={op} onChange={e => setOp(e.target.value as OpId)} className={selectCls}>{OPS.map(o => <option key={o} value={o}>{t.ops[o]}</option>)}</select></label>
      {op === 'scale' && field(t.k, k, setK)}
      {op === 'pow' && field(t.n, n, setN)}
      <div className="grid gap-5 md:grid-cols-2">
        {grid(A, setA, 'A')}
        {TWO.has(op) && grid(B, setB, 'B')}
      </div>
      <p className="text-xs text-muted-foreground">{t.paste}</p>
      {TWO.has(op) && <Button variant="secondary" onClick={() => { setA(B); setB(A); }}><ArrowLeftRight className="h-4 w-4" />{t.swap}</Button>}

      {'error' in out ? <Alert variant="error">{out.error}</Alert> : (
        <>
          <ResultBox title={`${t.result}: ${t.ops[op]}`}>
            {out.value && <MathText>{showRat(out.value, L, decimals)}</MathText>}
            {out.matrix && <div className="text-lg"><MatrixView matrix={out.matrix} lang={L} decimals={decimals} testId="result-matrix" label={t.result} /></div>}
          </ResultBox>
          <div className="flex flex-wrap items-center gap-3">
            <CopyButton label={t.copy} value={out.matrix ? matText(out.matrix) : ratText(out.value!)} />
            {out.matrix && <Button variant="secondary" onClick={() => setA(make(out.matrix!.map(r => r.map(ratText))))}>{t.use}</Button>}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={decimals} onChange={e => setDecimals(e.target.checked)} className="h-4 w-4 accent-accent" />{t.decimals}</label>
          </div>
          {out.note && <p className="text-sm text-muted-foreground">{out.note}</p>}
          <StepList title={t.steps} steps={out.steps} />
        </>
      )}
    </div>
  );
}
