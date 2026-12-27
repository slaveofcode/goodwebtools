import { useMemo, useRef, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { solvePoly, solveSystem, solveText, type EqError, type PolyResult, type SystemResult } from '@/tools/calculators/equation.lib';
import { formatMath } from '@/tools/calculators/mathnum.lib';
import { parseRat, ratText, sub, toNumber, ZERO, type Rat } from '@/tools/calculators/rational.lib';
import { localizePath, type Lang } from '@/i18n/config';
import { MathText, ResultBox, StepList, TabBar } from './MathParts';
import { MatrixView } from './MatrixView';

const TR = {
  en: {
    intro: 'Type an equation the way you would write it, or fill in the numbers. Linear, quadratic and cubic equations and systems with two or three unknowns are solved exactly, with the steps.',
    mode: 'Kind of equation', tabs: { type: 'Type it', linear: 'Linear', quadratic: 'Quadratic', cubic: 'Cubic', two: '2 unknowns', three: '3 unknowns' },
    eq: 'Equation', eqHint: 'For a system, put each equation on its own line. Write powers as x^2 or x².', examples: 'Examples:', insert: (k: string) => `Insert ${k}`,
    coef: (n: string) => `Number ${n}`, coefSys: (e: number, n: string) => `Equation ${e}: ${n}`, right: 'right side', numbers: 'Fractions such as 3/4 and decimals work. An empty box counts as 0.',
    solution: 'Solution', root: (n: number) => `Solution ${n}`, none: 'No solution', all: 'Every number is a solution', noReal: 'There are no real solutions. The two complex ones are shown.', repeated: (n: number) => `repeated ${n} times`,
    many: 'Endless solutions', manyNote: (v: string) => `You can choose ${v} freely; the other values follow.`, steps: 'Step by step', start: 'Write the equations as a table of coefficients.', rows: 'R1 is the first equation, R2 the second, and so on.', copy: 'Copy solution',
    disc: 'Discriminant', vertex: 'Turning point', factored: 'Factored form', lower: { linear: 'The first number is 0, so this is a simpler equation.' }, graph: 'See the curve in the', graphLink: 'Graphing Calculator', badNum: (s: string) => `Not a number: ${s}`,
    err: {
      empty: 'Type an equation.', syntax: 'This cannot be read. Check the brackets and signs, for example 2x + 3 = 7.', divide: 'Dividing by an unknown or by 0 is not supported. Multiply both sides by the denominator first.', power: 'Use whole-number powers up to 9.', equals: 'Each equation needs exactly one = sign.',
      degree: 'Equations above the third power are not supported.', nonlinear: 'A system can only contain linear equations, so no x², x·y and the like.', unknowns: 'There is more than one unknown. Add another equation on a new line.', vars: 'A system can have up to 3 unknowns and 6 equations.', long: 'This is too long. Use at most 200 characters per equation.',
    } as Record<EqError, string>,
  },
  id: {
    intro: 'Ketik persamaan seperti biasa Anda menulisnya, atau isi angkanya saja. Persamaan linear, kuadrat, dan kubik serta sistem dengan dua atau tiga variabel diselesaikan secara tepat beserta langkahnya.',
    mode: 'Jenis persamaan', tabs: { type: 'Ketik sendiri', linear: 'Linear', quadratic: 'Kuadrat', cubic: 'Kubik', two: 'SPLDV (2 variabel)', three: 'SPLTV (3 variabel)' },
    eq: 'Persamaan', eqHint: 'Untuk sistem persamaan, tulis setiap persamaan di baris sendiri. Pangkat ditulis x^2 atau x².', examples: 'Contoh:', insert: (k: string) => `Sisipkan ${k}`,
    coef: (n: string) => `Angka ${n}`, coefSys: (e: number, n: string) => `Persamaan ${e}: ${n}`, right: 'ruas kanan', numbers: 'Bisa diisi pecahan seperti 3/4 dan desimal. Kotak kosong dihitung 0.',
    solution: 'Penyelesaian', root: (n: number) => `Penyelesaian ${n}`, none: 'Tidak ada penyelesaian', all: 'Semua bilangan adalah penyelesaian', noReal: 'Tidak ada penyelesaian real. Dua akar kompleksnya ditampilkan.', repeated: (n: number) => `akar kembar ${n} kali`,
    many: 'Penyelesaian tak terhingga', manyNote: (v: string) => `Nilai ${v} boleh dipilih bebas; nilai lainnya mengikuti.`, steps: 'Langkah pengerjaan', start: 'Tulis persamaannya sebagai tabel koefisien.', rows: 'B1 adalah persamaan pertama, B2 persamaan kedua, dan seterusnya.', copy: 'Salin penyelesaian',
    disc: 'Diskriminan', vertex: 'Titik puncak', factored: 'Bentuk faktor', lower: { linear: 'Angka pertamanya 0, jadi persamaannya lebih sederhana.' }, graph: 'Lihat kurvanya di', graphLink: 'Kalkulator Grafik Fungsi', badNum: (s: string) => `Bukan angka: ${s}`,
    err: {
      empty: 'Ketik sebuah persamaan.', syntax: 'Persamaan ini tidak terbaca. Periksa tanda kurung dan tanda hitungnya, contoh: 2x + 3 = 7.', divide: 'Pembagian dengan variabel atau dengan 0 belum bisa. Kalikan dulu kedua ruas dengan penyebutnya.', power: 'Gunakan pangkat bilangan bulat sampai 9.', equals: 'Setiap persamaan perlu tepat satu tanda =.',
      degree: 'Persamaan di atas pangkat tiga belum bisa.', nonlinear: 'Sistem hanya boleh berisi persamaan linear, jadi tanpa x², x·y, dan sejenisnya.', unknowns: 'Ada lebih dari satu variabel. Tambahkan persamaan lain di baris baru.', vars: 'Sistem bisa memuat paling banyak 3 variabel dan 6 persamaan.', long: 'Terlalu panjang. Maksimal 200 karakter per persamaan.',
    } as Record<EqError, string>,
  },
};
type Tab = keyof (typeof TR)['en']['tabs'];
const EXAMPLES = ['2(x + 3) = 5x − 9', 'x² − 5x + 6 = 0', 'x² + 2x + 5 = 0', 'x³ − 6x² + 11x − 6 = 0', '2x + 3y = 12\nx − y = 1', 'x + y + z = 6\n2y + 5z = −4\n2x + 5y − z = 27'];
const KEYS = ['x', 'y', 'z', '²', '³', '^', '(', ')', '+', '−', '/', '='];
const START: Record<Exclude<Tab, 'type'>, string[]> = {
  linear: ['5', '-3', '2', '9'], quadratic: ['1', '-1', '-6'], cubic: ['1', '-6', '11', '-6'],
  two: ['2', '3', '12', '1', '-1', '1'], three: ['1', '1', '1', '6', '0', '2', '5', '-4', '2', '5', '-1', '27'],
};
/** What stands behind each box. "=" starts the right-hand side. */
const LAYOUT: Record<Exclude<Tab, 'type'>, string[]> = { linear: ['x +', '= ', 'x +', ''], quadratic: ['x^2 +', 'x +', '= 0'], cubic: ['x^3 +', 'x^2 +', 'x +', '= 0'], two: ['x +', 'y =', ''], three: ['x +', 'y +', 'z =', ''] };

export default function EquationSolver({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en', t = TR[L];
  const [tab, setTab] = useState<Tab>('type');
  const [text, setText] = useState('2x² + 5x − 3 = 0');
  const [nums, setNums] = useState(START);
  const box = useRef<HTMLTextAreaElement>(null);

  const out = useMemo((): PolyResult | SystemResult | { error: EqError } | { bad: string } => {
    if (tab === 'type') return solveText(text, L);
    const raw = nums[tab], v: Rat[] = [];
    for (const s of raw) { const r = s.trim() ? parseRat(s, L) : ZERO; if (!r) return { bad: s }; v.push(r); }
    if (tab === 'linear') return solvePoly([sub(v[1], v[3]), sub(v[0], v[2])], 'x', L);
    if (tab === 'quadratic' || tab === 'cubic') return solvePoly([...v].reverse(), 'x', L);
    const n = tab === 'two' ? 2 : 3;
    return solveSystem(Array.from({ length: n }, (_, i) => v.slice(i * (n + 1), (i + 1) * (n + 1))), ['x', 'y', 'z'].slice(0, n), L);
  }, [tab, text, nums, L]);

  const insert = (k: string) => {
    const el = box.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    setText(text.slice(0, a) + k + text.slice(b));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + k.length, a + k.length); });
  };

  const poly = 'type' in out && out.type === 'poly' ? out : null, system = 'type' in out && out.type === 'system' ? out : null;
  const answers: { name: string; exact: string; approx?: string; note?: string }[] = poly
    ? poly.roots.map((r, i) => ({ name: `${poly.variable}${poly.roots.length > 1 ? ['₁', '₂', '₃'][i] : ''}`, exact: r.text, approx: r.exact && r.approx !== r.text ? r.approx : undefined, note: r.times > 1 ? t.repeated(r.times) : undefined }))
    : (system?.values ?? []).map((v, i) => ({ name: system!.vars[i], exact: ratText(v), approx: v.d > 1n ? formatMath(toNumber(v), L) : undefined }));
  const free = system?.general?.filter(g => !g.includes('=')) ?? [];
  const copy = system?.general ? system.general.filter(g => g.includes('=')).join('\n') : answers.map(a => `${a.name} ${a.exact.startsWith('≈') ? a.exact : `= ${a.exact}`}${a.approx ? ` ≈ ${a.approx}` : ''}`).join('\n');

  const boxes = (k: Exclude<Tab, 'type'>) => {
    const per = LAYOUT[k].length, sys = k === 'two' || k === 'three', letters = sys ? [...['x', 'y', 'z'].slice(0, per - 1), t.right] : ['a', 'b', 'c', 'd'];
    return (
      <div data-testid="boxes" className="space-y-3">
        {Array.from({ length: nums[k].length / per }, (_, row) => (
          <div key={row} className="flex flex-wrap items-center gap-x-1.5 gap-y-2 text-lg font-bold">
            {LAYOUT[k].map((after, j) => {
              const at = row * per + j;
              return (
                <span key={j} className="inline-flex items-center gap-1.5">
                  <input aria-label={sys ? t.coefSys(row + 1, letters[j]) : t.coef(letters[j])} value={nums[k][at]} placeholder="0" autoComplete="off" onChange={e => setNums(n => ({ ...n, [k]: n[k].map((x, q) => (q === at ? e.target.value : x)) }))}
                    className="w-14 border-2 border-border bg-muted p-2 text-center text-sm tabular-nums" />
                  {after && <span className="whitespace-nowrap"><MathText>{after}</MathText></span>}
                </span>
              );
            })}
          </div>
        ))}
        <p className="text-xs text-muted-foreground">{t.numbers}</p>
      </div>
    );
  };

  const fact = (k: string, v: string, id: string) => <div className="min-w-0 border-2 border-border p-3"><dt className="text-xs text-muted-foreground">{k}</dt><dd data-testid={id} className="break-words font-bold"><MathText>{v}</MathText></dd></div>;
  const simpler = poly && ((tab === 'quadratic' && poly.degree < 2) || (tab === 'cubic' && poly.degree < 3));

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <TabBar label={t.mode} value={tab} onChange={setTab} tabs={(Object.keys(t.tabs) as Tab[]).map(id => ({ id, name: t.tabs[id] }))} />
      {tab === 'type' ? (
        <div className="space-y-2">
          <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.eq}</span>
            <textarea ref={box} data-testid="equation" value={text} onChange={e => setText(e.target.value)} rows={3} spellCheck={false} autoCapitalize="off" autoComplete="off" className="w-full border-2 border-border bg-muted p-2 font-mono text-lg" /></label>
          <div className="flex flex-wrap gap-1">{KEYS.map(k => <button key={k} aria-label={t.insert(k)} onMouseDown={e => e.preventDefault()} onClick={() => insert(k)} className="min-w-9 border-2 border-border bg-muted px-2 py-1 font-mono font-bold hover:shadow-brutal-sm">{k}</button>)}</div>
          <p className="text-xs text-muted-foreground">{t.eqHint}</p>
          <div className="flex flex-wrap items-center gap-1.5 text-xs"><span className="font-semibold">{t.examples}</span>{EXAMPLES.map(x => <button key={x} onClick={() => setText(x)} className="border border-border px-1.5 py-0.5 text-left font-mono hover:bg-muted">{x.split('\n').join(' ; ')}</button>)}</div>
        </div>
      ) : boxes(tab)}

      {'error' in out && <Alert variant="error">{t.err[out.error]}</Alert>}
      {'bad' in out && <Alert variant="error">{t.badNum(out.bad)}</Alert>}
      {simpler && <p className="text-sm font-semibold">{t.lower.linear}</p>}

      {(poly || system) && (
        <>
          <ResultBox title={t.solution}>
            {(poly?.kind === 'none' || system?.kind === 'none') && <span className="text-xl">{t.none}</span>}
            {poly?.kind === 'all' && <span className="text-xl">{t.all}</span>}
            {system?.kind === 'many' && <><span className="block text-xl">{t.many}</span>{system.general!.filter(g => g.includes('=')).map(g => <span key={g} className="block text-lg"><MathText>{g}</MathText></span>)}<span className="block text-sm font-medium">{t.manyNote(free.join(', '))}</span></>}
            <ul className="space-y-1 text-2xl">{answers.map(a => <li key={a.name + a.exact} data-testid="answer">{a.name} {!a.exact.startsWith('≈') && '= '}<MathText>{a.exact}</MathText>{a.approx && <span className="text-base font-medium"> ≈ {a.approx}</span>}{a.note && <span className="text-sm font-medium"> ({a.note})</span>}</li>)}</ul>
          </ResultBox>
          {poly?.discriminant !== undefined && poly.discriminant < 0n && <p className="text-sm font-semibold">{t.noReal}</p>}
          {poly?.vertex && <dl className="grid gap-2 text-sm sm:grid-cols-3">{fact(t.disc, `D = ${poly.discriminant}`, 'disc')}{fact(t.vertex, `(${poly.vertex.map(ratText).join(' ; ')})`, 'vertex')}{poly.factored && fact(t.factored, poly.factored, 'factored')}</dl>}
          {copy && <CopyButton label={t.copy} value={copy} />}
          {poly && <StepList title={t.steps} steps={poly.steps} />}
          {system && <><StepList title={t.steps} steps={[{ note: t.start, math: <MatrixView matrix={system.start} lang={L} bar={system.vars.length} /> }, ...system.steps.map(s => ({ note: s.note, math: <MatrixView matrix={s.matrix} lang={L} bar={system.vars.length} /> }))]} /><p className="text-xs text-muted-foreground">{t.rows}</p></>}
        </>
      )}
      <p className="text-sm">{t.graph} <a href={localizePath('/tools/graphing-calculator', lang)} className="font-bold underline">{t.graphLink}</a>.</p>
    </div>
  );
}
