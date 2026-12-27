import { Fragment, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { calcChain, compareFractions, decimalSteps, readField, simplifySteps, typedText, type Field, type FieldError, type Op, type Step } from '@/tools/calculators/fraction.lib';
import { mixedText, mul, int, ratText, toDecimal, type Rat } from '@/tools/calculators/rational.lib';
import type { Lang } from '@/i18n/config';
import { MathText, ResultBox, StepList, TabBar, fieldCls } from './MathParts';

const TR = {
  en: {
    intro: 'Add, subtract, multiply and divide fractions and mixed numbers, simplify and compare them, and turn decimals into fractions. Every answer is exact and comes with the steps.',
    tabs: { calc: 'Calculate', simplify: 'Simplify', compare: 'Compare', decimal: 'Decimal to fraction' }, mode: 'What to do',
    fraction: (n: number) => `Fraction ${n}`, whole: 'whole', num: 'numerator', den: 'denominator', op: (n: number) => `Operation ${n}`,
    hint: 'The first box is for a whole number or a decimal; leave it empty for a plain fraction.', add: 'Add a fraction', remove: (n: number) => `Remove fraction ${n}`,
    result: 'Result', mixed: 'Mixed number', improper: 'Fraction', dec: 'Decimal', pct: 'Percent', steps: 'Step by step', improperStep: 'Write every number as a simple fraction.',
    err: { empty: 'fill in the number.', bad: 'use whole numbers for the fraction, and a minus sign only in front.', zero: 'the denominator cannot be 0.' } as Record<FieldError, string>,
    divZero: 'You cannot divide by zero.', order: 'From small to large', orderNote: (d: string) => `Rewrite all of them with the common denominator ${d} and compare the numerators.`,
    decimal: 'Decimal number', decimalHint: 'Put a repeating part in brackets: 0.(3) is 0.333… and 0.1(6) is 0.1666…', decimalBad: 'Type one decimal number, such as 0.75 or 0.1(6).',
    repeats: 'The digits in brackets repeat forever.', cut: 'The repeating part is very long, so only the first digits are shown.', copy: 'Copy result',
  },
  id: {
    intro: 'Hitung penjumlahan, pengurangan, perkalian, dan pembagian pecahan biasa maupun campuran, sederhanakan, bandingkan, dan ubah desimal menjadi pecahan. Hasilnya tepat dan disertai langkahnya.',
    tabs: { calc: 'Hitung', simplify: 'Sederhanakan', compare: 'Bandingkan', decimal: 'Desimal ke pecahan' }, mode: 'Yang ingin dihitung',
    fraction: (n: number) => `Pecahan ${n}`, whole: 'bulat', num: 'pembilang', den: 'penyebut', op: (n: number) => `Operasi ${n}`,
    hint: 'Kotak pertama untuk bilangan bulat atau desimal; kosongkan untuk pecahan biasa.', add: 'Tambah pecahan', remove: (n: number) => `Hapus pecahan ${n}`,
    result: 'Hasil', mixed: 'Pecahan campuran', improper: 'Pecahan', dec: 'Desimal', pct: 'Persen', steps: 'Langkah pengerjaan', improperStep: 'Ubah semua bilangan menjadi pecahan biasa.',
    err: { empty: 'isi bilangannya.', bad: 'gunakan bilangan bulat untuk pecahannya, dan tanda minus hanya di depan.', zero: 'penyebut tidak boleh 0.' } as Record<FieldError, string>,
    divZero: 'Tidak bisa membagi dengan nol.', order: 'Dari kecil ke besar', orderNote: (d: string) => `Samakan semua penyebut menjadi ${d}, lalu bandingkan pembilangnya.`,
    decimal: 'Bilangan desimal', decimalHint: 'Tulis bagian berulang dalam kurung: 0,(3) berarti 0,333… dan 0,1(6) berarti 0,1666…', decimalBad: 'Ketik satu bilangan desimal, misalnya 0,75 atau 0,1(6).',
    repeats: 'Angka dalam kurung berulang tanpa akhir.', cut: 'Bagian berulangnya sangat panjang, jadi hanya angka awalnya yang ditampilkan.', copy: 'Salin hasil',
  },
};

type Tab = keyof (typeof TR)['en']['tabs'];
const F = (whole: string, num: string, den: string): Field => ({ whole, num, den });

export default function FractionCalculator({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en', t = TR[L];
  const [tab, setTab] = useState<Tab>('calc');
  const [fields, setFields] = useState<Field[]>([F('1', '1', '2'), F('', '2', '3')]);
  const [ops, setOps] = useState<Op[]>(['+']);
  const [single, setSingle] = useState<Field>(F('', '84', '126'));
  const [dec, setDec] = useState(L === 'id' ? '0,1(6)' : '0.1(6)');

  const read = fields.map(f => readField(f, L));
  const ok = read.every(r => r.value);
  const values = read.flatMap(r => (r.value ? [r.value] : []));
  const setField = (i: number, patch: Partial<Field>) => setFields(fs => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));

  // Called as plain functions, not as <Components>, so typing does not remount the inputs.
  const boxes = (f: Field, set: (p: Partial<Field>) => void, name: string) => (
    <div role="group" aria-label={name} className="inline-flex items-center gap-2">
      <input aria-label={`${name}: ${t.whole}`} placeholder={t.whole} value={f.whole} onChange={e => set({ whole: e.target.value })} autoComplete="off" className={`${fieldCls} !w-20 text-center`} />
      <span className="flex w-24 flex-col gap-1">
        <input aria-label={`${name}: ${t.num}`} value={f.num} onChange={e => set({ num: e.target.value })} autoComplete="off" className={`${fieldCls} text-center`} />
        <span aria-hidden="true" className="border-t-2 border-foreground" />
        <input aria-label={`${name}: ${t.den}`} value={f.den} onChange={e => set({ den: e.target.value })} autoComplete="off" className={`${fieldCls} text-center`} />
      </span>
    </div>
  );
  const problems = (list: ReturnType<typeof readField>[]) => {
    const bad = list.flatMap((r, i) => (r.error ? [`${t.fraction(i + 1)}: ${t.err[r.error]}`] : []));
    return bad.length ? <Alert variant="error">{bad.map(b => <p key={b}>{b}</p>)}</Alert> : null;
  };
  const answer = (v: Rat) => {
    const d = toDecimal(v, L), p = toDecimal(mul(v, int(100)), L), mixed = mixedText(v);
    return (
      <>
        <ResultBox title={t.result}><MathText>{ratText(v)}</MathText></ResultBox>
        <dl data-testid="forms" className="grid gap-2 text-sm sm:grid-cols-3">
          {[[t.mixed, mixed], [t.dec, d.text], [t.pct, `${p.text}%`]].map(([k, x]) => (
            <div key={k} className="min-w-0 border-2 border-border p-3"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="break-words text-lg font-bold tabular-nums"><MathText>{x}</MathText></dd></div>
          ))}
        </dl>
        {d.kind !== 'exact' && <p className="text-xs text-muted-foreground">{d.kind === 'cut' ? t.cut : t.repeats}</p>}
        <CopyButton label={t.copy} value={`${ratText(v)}${mixed === ratText(v) ? '' : ` = ${mixed}`} = ${d.text}`} />
      </>
    );
  };

  const chain = ok ? calcChain(values, ops, L) : null;
  const typed = fields.map((f, i) => [typedText(f), read[i].value] as const);
  const rewritten = ok ? typed.filter(([s, v]) => s !== ratText(v!)).map(([s, v]) => `${s} = ${ratText(v!)}`).join(L === 'id' ? ' ; ' : ', ') : '';
  const withFirst = (steps: Step[]): Step[] => (rewritten ? [{ note: t.improperStep, math: rewritten }, ...steps] : steps);
  const one = readField(single, L);
  // Simplify works on the fraction as typed (84/126), so the GCD step is visible.
  const asTyped = /^-?\d+$/.test(single.num.trim()) && /^\d+$/.test(single.den.trim()) && !single.whole.trim();
  const simple = one.value ? (asTyped ? simplifySteps(BigInt(single.num.trim()), BigInt(single.den.trim()), L) : simplifySteps(one.value.n, one.value.d, L)) : null;
  const cmpd = ok ? compareFractions(values) : null;
  const d2f = decimalSteps(dec, L);

  const list = (withOps: boolean) => (
    <div className="space-y-3">
      <div data-testid="fractions" className="flex flex-wrap items-center gap-3">
        {fields.map((f, i) => (
          <Fragment key={i}>
            {withOps && i > 0 && (
              <select aria-label={t.op(i)} value={ops[i - 1]} onChange={e => setOps(o => o.map((x, j) => (j === i - 1 ? (e.target.value as Op) : x)))} className="border-2 border-border bg-background px-3 py-2 text-lg font-black">
                {([['+', '+'], ['-', '−'], ['×', '×'], ['÷', '÷']] as const).map(([v, s]) => <option key={v} value={v}>{s}</option>)}
              </select>
            )}
            <span className="inline-flex items-center gap-1">
              {boxes(f, p => setField(i, p), t.fraction(i + 1))}
              {fields.length > 2 && <button aria-label={t.remove(i + 1)} onClick={() => { setFields(fs => fs.filter((_, j) => j !== i)); setOps(o => o.filter((_, j) => j !== Math.max(0, i - 1))); }} className="p-1 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>}
            </span>
          </Fragment>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t.hint}</p>
      {fields.length < 8 && <Button variant="secondary" onClick={() => { setFields(fs => [...fs, F('', '1', '4')]); setOps(o => [...o, '+']); }}><Plus className="h-4 w-4" />{t.add}</Button>}
      {problems(read)}
    </div>
  );

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <TabBar label={t.mode} value={tab} onChange={setTab} tabs={(Object.keys(t.tabs) as Tab[]).map(id => ({ id, name: t.tabs[id] }))} />

      {tab === 'calc' && (
        <>
          {list(true)}
          {chain?.error && <Alert variant="error">{t.divZero}</Alert>}
          {chain?.value && <>{answer(chain.value)}<StepList title={t.steps} steps={withFirst(chain.steps)} /></>}
        </>
      )}
      {tab === 'simplify' && (
        <>
          {boxes(single, p => setSingle(s => ({ ...s, ...p })), t.improper)}
          <p className="text-xs text-muted-foreground">{t.hint}</p>
          {problems([one])}
          {simple && <>{answer(simple.value)}<StepList title={t.steps} steps={simple.steps} /></>}
        </>
      )}
      {tab === 'compare' && (
        <>
          {list(false)}
          {cmpd && (
            <>
              <ResultBox title={t.order}><MathText>{cmpd.order.map((k, i) => `${i ? ` ${cmpd.signs[i - 1]} ` : ''}${typedText(fields[k])}`).join('')}</MathText></ResultBox>
              <StepList title={t.steps} steps={[{ note: t.orderNote(String(cmpd.common)), math: fields.map((f, i) => `${typedText(f)} = ${cmpd.numerators[i]}/${cmpd.common}`).join(' ; ') }]} />
            </>
          )}
        </>
      )}
      {tab === 'decimal' && (
        <>
          <label className="block max-w-xs space-y-1 text-sm">
            <span className="block font-semibold">{t.decimal}</span>
            <input value={dec} onChange={e => setDec(e.target.value)} autoComplete="off" className={fieldCls} />
          </label>
          <p className="text-xs text-muted-foreground">{t.decimalHint}</p>
          {d2f ? <>{answer(d2f.value)}<StepList title={t.steps} steps={d2f.steps} /></> : <Alert variant="error">{t.decimalBad}</Alert>}
        </>
      )}
    </div>
  );
}
