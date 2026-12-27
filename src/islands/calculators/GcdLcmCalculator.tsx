import { useDeferredValue, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { analyse, divisorCount, divisors, euclid, factorTree, gcdAll, ladder, parseIntegers, powersText, MAX_NUMBERS, type Factor, type Tree } from '@/tools/calculators/gcd.lib';
import type { Lang } from '@/i18n/config';
import { MathText, ResultBox, TabBar, fieldCls } from './MathParts';

const TR = {
  en: {
    intro: 'Type one or more whole numbers to get their greatest common divisor, least common multiple, prime factors and divisors, with the working in the style you prefer.',
    numbers: 'Numbers', hint: `Separate with spaces or commas. Up to ${MAX_NUMBERS} numbers of 20 digits each; write large numbers without thousands commas.`,
    bad: (s: string) => `Not used, because only whole numbers from 1 up to 20 digits work: ${s}`, many: `Only the first ${MAX_NUMBERS} numbers are used.`, empty: 'Type at least one whole number above 0.',
    gcd: 'GCD (greatest common divisor)', lcm: 'LCM (least common multiple)', factors: 'Prime factors and divisors', prime: 'Prime number', composite: 'Not prime', one: 'Neither prime nor composite',
    divs: (n: string) => `${n} divisors`, copy: 'Copy results', method: 'Method', m: { powers: 'Prime powers', table: 'Division table', tree: 'Factor tree', euclid: 'Euclid' },
    gcdPow: 'GCD: take the primes found in every number, each with its smallest power.', lcmPow: 'LCM: take every prime once, with its largest power.',
    tableNote: 'Divide by a prime as long as it fits at least one number. The highlighted primes divide all numbers and multiply to the GCD. All primes together multiply to the LCM.', by: 'Prime',
    euclidNote: 'Divide, then repeat with the divisor and the remainder. The last divisor before remainder 0 is the GCD.', coprime: 'These numbers have no common factor except 1.', first: (n: number) => `The first ${n} are shown.`, tree: (n: string) => `Factor tree of ${n}`,
  },
  id: {
    intro: 'Ketik satu bilangan bulat atau lebih untuk mencari FPB, KPK, faktor prima, dan semua faktornya, lengkap dengan cara pengerjaan yang Anda pilih.',
    numbers: 'Bilangan', hint: `Pisahkan dengan spasi atau koma. Maksimal ${MAX_NUMBERS} bilangan, masing-masing sampai 20 digit.`,
    bad: (s: string) => `Tidak dipakai, karena hanya bilangan bulat mulai dari 1 sampai 20 digit yang bisa dihitung: ${s}`, many: `Hanya ${MAX_NUMBERS} bilangan pertama yang dipakai.`, empty: 'Ketik minimal satu bilangan bulat di atas 0.',
    gcd: 'FPB (faktor persekutuan terbesar)', lcm: 'KPK (kelipatan persekutuan terkecil)', factors: 'Faktor prima dan semua faktor', prime: 'Bilangan prima', composite: 'Bukan prima', one: 'Bukan prima dan bukan komposit',
    divs: (n: string) => `${n} faktor`, copy: 'Salin hasil', method: 'Cara', m: { powers: 'Pangkat faktor prima', table: 'Tabel pembagian', tree: 'Pohon faktor', euclid: 'Euclid' },
    gcdPow: 'FPB: ambil faktor prima yang ada di semua bilangan, dengan pangkat terkecil.', lcmPow: 'KPK: ambil semua faktor prima, masing-masing dengan pangkat terbesar.',
    tableNote: 'Bagi dengan bilangan prima selama masih bisa membagi minimal satu bilangan. Prima yang diberi warna membagi semua bilangan dan hasil kalinya adalah FPB. Hasil kali semua prima adalah KPK.', by: 'Prima',
    euclidNote: 'Bagi, lalu ulangi dengan pembagi dan sisanya. Pembagi terakhir sebelum sisanya 0 adalah FPB.', coprime: 'Bilangan-bilangan ini tidak punya faktor persekutuan selain 1.', first: (n: number) => `Ditampilkan ${n} faktor pertama.`, tree: (n: string) => `Pohon faktor dari ${n}`,
  },
};
type Method = 'powers' | 'table' | 'tree' | 'euclid';

function TreeView({ tree, label }: { tree: Tree; label: string }) {
  const levels: { v: string; leaf?: string }[] = [];
  for (let n: Tree | undefined = tree; n; n = n.right) levels.push({ v: String(n.value), leaf: n.left === undefined ? undefined : String(n.left) });
  const step = Math.max(34, levels[0].v.length * 4 + 12), left = Math.max(50, levels[0].v.length * 4 + 10, ...levels.map((l, i) => (l.leaf?.length ?? 0) * 4 + 44 - i * step));
  const W = left + levels.length * step + 30, H = levels.length * 48;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="max-w-none shrink-0 text-[13px] font-bold">
      {levels.map((l, i) => {
        const x = left + i * step, y = 18 + i * 48, w = l.v.length * 8 + 14, last = l.leaf === undefined;
        const lw = (l.leaf?.length ?? 0) * 8 + 14;
        return (
          <g key={i}>
            {!last && <><line x1={x} y1={y + 10} x2={x - 32} y2={y + 38} className="stroke-foreground" strokeWidth="1.5" /><line x1={x} y1={y + 10} x2={x + step} y2={y + 38} className="stroke-foreground" strokeWidth="1.5" /></>}
            <rect x={x - w / 2} y={y - 12} width={w} height={24} rx={last ? 12 : 0} className={last ? 'fill-lime-200 stroke-foreground' : 'fill-background stroke-foreground'} strokeWidth="1.5" />
            <text x={x} y={y + 5} textAnchor="middle" fill={last ? '#000' : 'currentColor'}>{l.v}</text>
            {!last && <><rect x={x - 32 - lw / 2} y={y + 36} width={lw} height={24} rx="12" className="fill-lime-200 stroke-foreground" strokeWidth="1.5" /><text x={x - 32} y={y + 53} textAnchor="middle" fill="#000">{l.leaf}</text></>}
          </g>
        );
      })}
    </svg>
  );
}

export default function GcdLcmCalculator({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en', t = TR[L];
  const [text, setText] = useState('12, 18, 24');
  const [method, setMethod] = useState<Method>('powers');
  const typed = useDeferredValue(text);
  const { values, bad, many } = useMemo(() => { const p = parseIntegers(typed, L); return { values: p.values.slice(0, MAX_NUMBERS), bad: p.bad, many: p.values.length > MAX_NUMBERS }; }, [typed, L]);
  const a = useMemo(() => analyse(values), [values]);
  const several = values.length > 1;
  const nf = (n: bigint | number) => n.toLocaleString(L === 'id' ? 'id-ID' : 'en-US');
  const status = (f: Factor[]) => (f.length === 0 ? t.one : f.length === 1 && f[0][1] === 1 ? t.prime : t.composite);
  const note = 'text-sm text-muted-foreground';
  const methods = (['powers', 'table', 'tree', 'euclid'] as const).filter(k => several || k === 'tree');
  const shown = methods.includes(method) ? method : 'tree';
  const [gName, lName] = L === 'id' ? ['FPB', 'KPK'] : ['GCD', 'LCM'];
  const euclids = useMemo(() => {
    let g = values[0] ?? 0n;
    return values.slice(1).map(v => {
      const from = g, lines = euclid(g, v);
      g = gcdAll([g, v]);
      return { title: `${gName}(${from}, ${v}) = ${g}`, lines };
    });
  }, [values, gName]);
  const copy = [...(several ? [`${gName} = ${a.gcd}`, `${lName} = ${a.lcm}`] : []), ...values.map((v, i) => `${v} = ${powersText(a.factors[i])}`)].join('\n');

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <label className="block space-y-1 text-sm">
        <span className="block font-semibold">{t.numbers}</span>
        <input data-testid="numbers" value={text} onChange={e => setText(e.target.value)} autoComplete="off" className={`${fieldCls} text-base`} />
        <span className="block text-xs text-muted-foreground">{t.hint}</span>
      </label>
      {bad.length > 0 && <Alert variant="error">{t.bad(bad.slice(0, 8).join(', '))}</Alert>}
      {many && <p className="text-sm font-semibold">{t.many}</p>}
      {!values.length && !bad.length && <Alert variant="error">{t.empty}</Alert>}

      {several && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <ResultBox title={t.gcd} testId="gcd">{nf(a.gcd)}</ResultBox>
            <ResultBox title={t.lcm} testId="lcm">{nf(a.lcm)}</ResultBox>
          </div>
          {a.gcd === 1n && <p className="text-sm">{t.coprime}</p>}
        </>
      )}

      {values.length > 0 && (
        <>
          <section className="space-y-2">
            <h2 className="text-sm font-black uppercase tracking-wide">{t.factors}</h2>
            <ul data-testid="factors" className="space-y-2">
              {values.map((v, i) => {
                const f = a.factors[i], count = divisorCount(f);
                return (
                  <li key={i} className="min-w-0 border-2 border-border p-3 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="min-w-0 break-words text-lg font-black tabular-nums">{String(v)} = <MathText>{powersText(f)}</MathText></span><span className="font-semibold">{status(f)}</span></div>
                    <p className="mt-1 break-words text-muted-foreground"><span className="font-semibold">{t.divs(nf(count))}:</span> {divisors(f).slice(0, 60).join(', ')}{count > 60 && `… ${t.first(60)}`}</p>
                  </li>
                );
              })}
            </ul>
            <CopyButton label={t.copy} value={copy} />
          </section>

          <section className="space-y-3">
            <TabBar label={t.method} value={shown} onChange={setMethod} tabs={methods.map(id => ({ id, name: t.m[id] }))} />
            {shown === 'powers' && (
              <div data-testid="method" className="space-y-2 border-2 border-border p-3">
                <p className={note}>{t.gcdPow}</p><p className="break-words font-bold">{gName} = <MathText>{a.gcdText}</MathText> = {String(a.gcd)}</p>
                <p className={note}>{t.lcmPow}</p><p className="break-words font-bold">{lName} = <MathText>{a.lcmText}</MathText> = {String(a.lcm)}</p>
              </div>
            )}
            {shown === 'table' && (
              <>
                <p className={note}>{t.tableNote}</p>
                <div className="overflow-x-auto">
                  <table data-testid="method" className="text-right font-bold tabular-nums">
                    <thead><tr className="border-b-2 border-border"><th className="border-r-2 border-border p-2">{t.by}</th>{values.map((v, i) => <th key={i} className="p-2">{String(v)}</th>)}</tr></thead>
                    <tbody>{ladder(values, a.factors).map((r, i) => <tr key={i}><td className={`border-r-2 border-border p-2 ${r.shared ? 'bg-lime-200 text-black' : ''}`}>{String(r.prime)}</td>{r.row.map((v, j) => <td key={j} className="p-2">{String(v)}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              </>
            )}
            {shown === 'tree' && <div data-testid="method" className="flex flex-wrap gap-4">{values.map((v, i) => <div key={i} className="max-w-full overflow-x-auto border-2 border-border p-2"><TreeView tree={factorTree(v, a.factors[i])} label={`${t.tree(String(v))}: ${powersText(a.factors[i])}`} /></div>)}</div>}
            {shown === 'euclid' && (
              <div data-testid="method" className="space-y-3">
                <p className={note}>{t.euclidNote}</p>
                {euclids.map((e, i) => <div key={i} className="overflow-x-auto border-2 border-border p-3 text-sm tabular-nums"><p className="font-black">{e.title}</p>{e.lines.map((l, j) => <p key={j}>{l}</p>)}</div>)}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
