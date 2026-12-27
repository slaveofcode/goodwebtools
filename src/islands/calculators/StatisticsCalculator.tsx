import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { describeData, describeGrouped, histogram, parseNumbers, parseTable, type Bin, type Mark, type QuartileMethod, type Weighted } from '@/tools/calculators/statistics.lib';
import { formatMath } from '@/tools/calculators/mathnum.lib';
import type { Lang } from '@/i18n/config';
import { StepList, TabBar, selectCls } from './MathParts';

const TR = {
  en: {
    intro: 'Paste your numbers, or a table with frequencies, and get the average, median, mode, quartiles, variance and standard deviation. Nothing leaves your browser.',
    mode: 'Kind of data', tabs: { list: 'List of numbers', freq: 'Value + frequency', grouped: 'Grouped classes' },
    labels: { list: 'Your numbers', freq: 'One value and its frequency per line', grouped: 'One class and its frequency per line' },
    hints: { list: 'Separate with spaces, commas, semicolons or new lines. A column copied from Excel or Google Sheets works too.', freq: 'For example “7 5” means the value 7 occurs 5 times. Two copied spreadsheet columns work too.', grouped: 'For example “50-59 6”. Classes such as 40-49 and 50-59 use the real edges 39.5, 49.5 and 59.5.' },
    mark: 'Decimal mark', marks: { auto: 'Detect', '.': 'Point: 7.5', ',': 'Comma: 7,5' }, method: 'Quartile method',
    methods: { halves: 'Median of each half (school)', inc: 'Inclusive (Excel QUARTILE.INC)', exc: 'Exclusive (Excel QUARTILE.EXC)' },
    skipped: (s: string) => `Not counted because it is not a number: ${s}`, badLines: (s: string) => `Skipped lines without a value and a whole-number frequency: ${s}`,
    empty: 'Type at least one number.', overlap: 'Two classes overlap. Each class must start after the one before it ends.', unequal: 'The classes do not all have the same width, so the mode formula is only a rough guide.',
    mean: 'Mean (average)', median: 'Median', modes: 'Mode', noMode: 'No mode', count: 'Count (n)', sum: 'Sum', min: 'Smallest', max: 'Largest', range: 'Range', q1: 'Quartile 1 (Q1)', q3: 'Quartile 3 (Q3)', iqr: 'Interquartile range',
    sdS: 'Standard deviation, sample (s)', sdP: 'Standard deviation, population (σ)', varS: 'Variance, sample (s²)', varP: 'Variance, population (σ²)', dev: 'Mean deviation', outliers: 'Possible outliers', none: 'None', oneValue: 'needs 2 or more',
    which: 'Use the sample figure when your numbers are a sample from a larger group, and the population figure when you have every member.',
    hist: 'Histogram', bins: 'Classes', auto: 'Automatic', from: 'From', to: 'to below', freq: 'Frequency', cum: 'Cumulative', mid: 'Midpoint', cls: 'Class', table: 'Frequency table', steps: 'How it is worked out', copy: 'Copy results',
    s1: 'Mean: add everything up and divide by how many there are.', s2: 'Add up the squared distances from the mean.', s3: 'Sample variance: divide by n − 1, then take the root for the standard deviation.', s4: 'Population variance: divide by n, then take the root.', g1: 'Mean: multiply each class midpoint by its frequency, add up and divide by n.',
    ex: { list: '80, 75, 90, 65, 85, 75, 70, 95, 80, 75', freq: '6 2\n7 5\n8 8\n9 4\n10 1' },
  },
  id: {
    intro: 'Tempel angka Anda, atau tabel berfrekuensi, untuk mendapatkan rata-rata, median, modus, kuartil, varians, dan simpangan baku. Tidak ada data yang keluar dari browser.',
    mode: 'Jenis data', tabs: { list: 'Data tunggal', freq: 'Nilai + frekuensi', grouped: 'Data kelompok' },
    labels: { list: 'Data Anda', freq: 'Satu nilai dan frekuensinya per baris', grouped: 'Satu kelas interval dan frekuensinya per baris' },
    hints: { list: 'Pisahkan dengan spasi, koma, titik koma, atau baris baru. Kolom yang disalin dari Excel atau Google Sheets juga bisa.', freq: 'Misalnya “7 5” berarti nilai 7 muncul 5 kali. Dua kolom dari spreadsheet juga bisa ditempel.', grouped: 'Misalnya “50-59 6”. Kelas seperti 40-49 dan 50-59 memakai tepi kelas 39,5, 49,5, dan 59,5.' },
    mark: 'Tanda desimal', marks: { auto: 'Deteksi otomatis', '.': 'Titik: 7.5', ',': 'Koma: 7,5' }, method: 'Metode kuartil',
    methods: { halves: 'Median tiap paruh data (sekolah)', inc: 'Inklusif (Excel QUARTILE.INC)', exc: 'Eksklusif (Excel QUARTILE.EXC)' },
    skipped: (s: string) => `Tidak dihitung karena bukan angka: ${s}`, badLines: (s: string) => `Baris yang dilewati karena tidak berisi nilai dan frekuensi bulat: ${s}`,
    empty: 'Ketik minimal satu angka.', overlap: 'Ada kelas yang tumpang tindih. Setiap kelas harus mulai setelah kelas sebelumnya berakhir.', unequal: 'Panjang kelasnya tidak sama, jadi rumus modus hanya perkiraan kasar.',
    mean: 'Rata-rata (mean)', median: 'Median', modes: 'Modus', noMode: 'Tidak ada modus', count: 'Banyak data (n)', sum: 'Jumlah', min: 'Terkecil', max: 'Terbesar', range: 'Jangkauan', q1: 'Kuartil 1 (Q1)', q3: 'Kuartil 3 (Q3)', iqr: 'Jangkauan antarkuartil',
    sdS: 'Simpangan baku sampel (s)', sdP: 'Simpangan baku populasi (σ)', varS: 'Varians sampel (s²)', varP: 'Varians populasi (σ²)', dev: 'Simpangan rata-rata', outliers: 'Kemungkinan pencilan', none: 'Tidak ada', oneValue: 'perlu 2 data atau lebih',
    which: 'Pakai nilai sampel jika data Anda hanya sebagian dari kelompok yang lebih besar, dan nilai populasi jika semua anggota terdata.',
    hist: 'Histogram', bins: 'Banyak kelas', auto: 'Otomatis', from: 'Dari', to: 'sampai kurang dari', freq: 'Frekuensi', cum: 'Kumulatif', mid: 'Titik tengah', cls: 'Kelas', table: 'Tabel frekuensi', steps: 'Cara menghitungnya', copy: 'Salin hasil',
    s1: 'Rata-rata: jumlahkan semua data lalu bagi dengan banyak data.', s2: 'Jumlahkan kuadrat selisih setiap data dengan rata-rata.', s3: 'Varians sampel: bagi dengan n − 1, lalu akarkan untuk simpangan baku.', s4: 'Varians populasi: bagi dengan n, lalu akarkan.', g1: 'Rata-rata: kalikan titik tengah tiap kelas dengan frekuensinya, jumlahkan, lalu bagi n.',
    ex: { list: '80, 75, 90, 65, 85, 75, 70, 95, 80, 75', freq: '6 2\n7 5\n8 8\n9 4\n10 1' },
  },
};
const GROUP_EX = '40-49 4\n50-59 6\n60-69 10\n70-79 4\n80-89 4\n90-99 2';
type Tab = 'list' | 'freq' | 'grouped';

/** x with a bar; the combining character U+0304 is misplaced in the site font. */
const Bar = () => <span className="border-t-2 border-current leading-none">x</span>;

function Histogram({ bins, label, fmt }: { bins: Bin[]; label: (b: Bin) => string; fmt: (n: number) => string }) {
  const W = 360, H = 200, left = 30, base = 172, top = bins.reduce((a, b) => Math.max(a, b.count), 1);
  const lo = bins[0].from, span = bins[bins.length - 1].to - lo, x = (v: number) => left + ((v - lo) / span) * (W - left - 14);
  const every = Math.ceil((bins.length + 1) / 6), edges = [...bins.map(b => b.from), bins[bins.length - 1].to];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={bins.map(b => `${label(b)}: ${b.count}`).join('; ')} className="w-full max-w-2xl" data-testid="histogram">
      {[0, top / 2, top].filter(Number.isInteger).map(v => {
        const y = base - (v / top) * 150;
        return <g key={v}><line x1={left} x2={W - 14} y1={y} y2={y} className="stroke-muted-foreground" strokeOpacity={v ? 0.25 : 1} /><text x={left - 4} y={y + 3} textAnchor="end" fontSize="9" className="fill-muted-foreground">{v}</text></g>;
      })}
      {bins.map((b, i) => {
        const h = (b.count / top) * 150, w = Math.max(1, x(b.to) - x(b.from) - 2);
        return <g key={i}><title>{`${label(b)}: ${b.count}`}</title><rect x={x(b.from)} y={16} width={w} height={156} fill="transparent" /><rect x={x(b.from) + 1} y={base - h} width={w} height={h} className="fill-accent" />{bins.length <= 12 && b.count > 0 && <text x={x(b.from) + 1 + w / 2} y={base - h - 4} textAnchor="middle" fontSize="9" className="fill-foreground">{b.count}</text>}</g>;
      })}
      {edges.map((v, i) => (i % every === 0 ? <text key={i} x={x(v)} y={base + 14} textAnchor="middle" fontSize="9" className="fill-muted-foreground">{fmt(v)}</text> : null))}
    </svg>
  );
}

export default function StatisticsCalculator({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en', t = TR[L];
  const [tab, setTab] = useState<Tab>('list');
  const [text, setText] = useState<Record<Tab, string>>({ list: t.ex.list, freq: t.ex.freq, grouped: GROUP_EX });
  const [mark, setMark] = useState<Mark>('auto');
  const [method, setMethod] = useState<QuartileMethod>('halves');
  const [bins, setBins] = useState('');
  const f = (n: number | null) => formatMath(n, L, 8);
  const short = (n: number) => formatMath(n, L, 5);

  const r = useMemo(() => {
    if (tab === 'list') {
      const p = parseNumbers(text.list, L, mark), data = p.values.map((v): Weighted => [v, 1]);
      return { data, stats: describeData(data, method), skipped: p.skipped, bad: [] as number[] };
    }
    const p = parseTable(text[tab], L);
    // A range pasted into the value table is a class, so it is reported instead of being guessed at.
    if (tab === 'freq') { const ok = p.rows.filter(x => x.lower === x.upper), data = ok.map((x): Weighted => [x.lower, x.freq]); return { data, stats: describeData(data, method), skipped: p.rows.filter(x => x.lower !== x.upper).map(x => `${x.lower}-${x.upper}`), bad: p.bad }; }
    return { data: [] as Weighted[], grouped: describeGrouped(p.rows), skipped: [] as string[], bad: p.bad };
  }, [tab, text, mark, method, L]);

  const g = r.grouped && r.grouped !== 'overlap' ? r.grouped : null, s = r.stats ?? g;
  const hist = useMemo(() => (g ? g.classes.map(c => ({ from: c.from, to: c.to, count: c.freq })) : histogram(r.data, bins ? Number(bins) : undefined)), [g, r.data, bins]);
  const binLabel = (b: Bin) => `${short(b.from)} – ${short(b.to)}`;
  const cut = (x: string[]) => `${x.slice(0, 8).join(', ')}${x.length > 8 ? '…' : ''}`;

  const rows: [string, string, string][] = s ? [
    ['mean', t.mean, f(s.mean)], ['median', t.median, f(s.median)], ['mode', t.modes, s.modes.length ? cut(s.modes.map(f)) : t.noMode],
    ['sd-sample', t.sdS, s.sdSample === null ? t.oneValue : f(s.sdSample)], ['sd-pop', t.sdP, f(s.sdPop)], ['n', t.count, f(s.n)],
    ['var-sample', t.varS, s.varSample === null ? t.oneValue : f(s.varSample)], ['var-pop', t.varP, f(s.varPop)], ['mean-dev', t.dev, f(s.meanDev)],
    ['q1', t.q1, f(s.q1)], ['q3', t.q3, f(s.q3)], ['iqr', t.iqr, f(s.iqr)],
    ...(r.stats ? [['sum', t.sum, f(r.stats.sum)], ['min', t.min, f(r.stats.min)], ['max', t.max, f(r.stats.max)], ['range', t.range, f(r.stats.range)], ['outliers', t.outliers, r.stats.outliers.length ? cut(r.stats.outliers.map(f)) : t.none]] as [string, string, string][] : []),
  ] : [];
  const shown = r.stats && r.stats.n <= 12 ? r.stats.pairs.flatMap(([v, k]) => Array(k).fill(f(v)) as string[]).map(v => (v.startsWith('-') ? `(${v})` : v)).join(' + ') : f(s?.sum ?? 0);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <TabBar label={t.mode} value={tab} onChange={setTab} tabs={(['list', 'freq', 'grouped'] as const).map(id => ({ id, name: t.tabs[id] }))} />
      <label className="block space-y-1 text-sm">
        <span className="block font-semibold">{t.labels[tab]}</span>
        <textarea data-testid="data" value={text[tab]} onChange={e => setText(x => ({ ...x, [tab]: e.target.value }))} rows={tab === 'list' ? 4 : 7} spellCheck={false} className="w-full border-2 border-border bg-muted p-2 font-mono text-sm" />
        <span className="block text-xs text-muted-foreground">{t.hints[tab]}</span>
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        {tab === 'list' && (
          <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.mark}</span>
            <select value={mark} onChange={e => setMark(e.target.value as Mark)} className={selectCls}>{(['auto', '.', ','] as const).map(m => <option key={m} value={m}>{t.marks[m]}</option>)}</select></label>
        )}
        {tab !== 'grouped' && (
          <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.method}</span>
            <select value={method} onChange={e => setMethod(e.target.value as QuartileMethod)} className={selectCls}>{(['halves', 'inc', 'exc'] as const).map(m => <option key={m} value={m}>{t.methods[m]}</option>)}</select></label>
        )}
      </div>
      {r.skipped.length > 0 && <p data-testid="skipped" className="border-2 border-border bg-yellow-300 p-2 text-sm text-black">{t.skipped(cut(r.skipped))}</p>}
      {r.bad.length > 0 && <p data-testid="skipped" className="border-2 border-border bg-yellow-300 p-2 text-sm text-black">{t.badLines(cut(r.bad.map(String)))}</p>}
      {r.grouped === 'overlap' ? <Alert variant="error">{t.overlap}</Alert> : !s && <Alert variant="error">{t.empty}</Alert>}

      {s && (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {rows.map(([id, k, v]) => (
              <div key={id} className={`min-w-0 border-2 border-border p-3 ${['mean', 'median', 'mode', 'sd-sample', 'sd-pop', 'n'].includes(id) ? 'bg-lime-100 text-black dark:bg-lime-900/40 dark:text-white' : ''}`}>
                <dt className="text-xs">{k}</dt><dd data-testid={id} className="break-words text-lg font-black tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted-foreground">{t.which}</p>
          {g?.unequal && <p className="text-sm font-semibold">{t.unequal}</p>}
          <CopyButton label={t.copy} value={rows.map(([, k, v]) => `${k}\t${v}`).join('\n')} />

          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black uppercase tracking-wide">{t.hist}</h2>
              {!g && (
                <label className="flex items-center gap-2 text-sm">{t.bins}
                  <select value={bins} onChange={e => setBins(e.target.value)} className="border-2 border-border bg-background px-2 py-1"><option value="">{t.auto}</option>{[3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
              )}
            </div>
            <Histogram bins={hist} label={binLabel} fmt={short} />
            <details className="text-sm" open={Boolean(g)}>
              <summary className="cursor-pointer font-semibold">{t.table}</summary>
              <div className="overflow-x-auto">
                <table data-testid="table" className="mt-2 w-full max-w-xl text-right tabular-nums">
                  <thead><tr className="border-b-2 border-border"><th className="p-1 text-left">{t.cls}</th>{g && <th className="p-1">{t.mid}</th>}<th className="p-1">{t.freq}</th><th className="p-1">{t.cum}</th></tr></thead>
                  <tbody>{hist.map((b, i) => <tr key={i} className="border-b border-border"><td className="p-1 text-left">{binLabel(b)}</td>{g && <td className="p-1">{f(g.classes[i].mid)}</td>}<td className="p-1">{b.count}</td><td className="p-1">{hist.slice(0, i + 1).reduce((a, x) => a + x.count, 0)}</td></tr>)}</tbody>
                </table>
              </div>
            </details>
          </section>

          <StepList title={t.steps} steps={[
            { note: g ? t.g1 : t.s1, math: <><Bar /> = ({shown}) ÷ {f(s.n)} = {f(s.mean)}</> },
            { note: t.s2, math: <>Σ(x − <Bar />)² = {f(s.ss)}</> },
            ...(s.varSample === null ? [] : [{ note: t.s3, math: <>s² = {f(s.ss)} ÷ {f(s.n - 1)} = {f(s.varSample)} → s = √{f(s.varSample)} = {f(s.sdSample)}</> }]),
            { note: t.s4, math: <>σ² = {f(s.ss)} ÷ {f(s.n)} = {f(s.varPop)} → σ = √{f(s.varPop)} = {f(s.sdPop)}</> },
          ]} />
        </>
      )}
    </div>
  );
}
