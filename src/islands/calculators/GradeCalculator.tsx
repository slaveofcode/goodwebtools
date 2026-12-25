import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Plus, RotateCcw, Scale, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import {
  analyse, neededFor, letterFor, parseNum, scaleWeights, validateScale, COMPONENT_PRESETS, LETTER_SCALES, type Component, type Needed,
} from '@/tools/calculators/grade.lib';
import { localizePath, type Lang } from '@/i18n/config';

interface Row { key: number; name: string; score: string; max: string; weight: string }
interface BandRow { key: number; letter: string; min: string }

const TR = {
  en: {
    intro: 'Enter each part of your grade with its weight to see where you stand, your final grade, and the score you still need. Leave a score empty if it has not been graded yet. Runs in your browser.',
    preset: 'Start from', parts: 'Grade parts', name: 'Part', score: 'Score', max: 'Out of', weight: 'Weight (%)', add: 'Add a part', remove: (n: string) => `Remove ${n}`, part: (n: number) => `part ${n}`,
    total: 'Total weight', scale: 'Scale to 100%',
    notHundred: (w: string) => `Your weights add up to ${w}%, not 100%. Results below divide by ${w}%, as if the parts listed were the whole grade. Add the missing part, or scale the weights.`,
    invalid: (rows: string) => `These rows are left out because a number is missing or not valid: ${rows}. “Out of” must be above 0; weights and scores cannot be negative.`,
    current: 'Grade so far', final: 'Final grade', pending: 'Waiting for ungraded parts', noneGraded: 'No scores yet',
    range: (lo: string, hi: string) => `Your final grade will be between ${lo} and ${hi}.`,
    needTitle: 'What do I need?', target: 'Final grade I want', targetBad: 'Type a target from 0 to 100.',
    left: (w: string, n: string) => `${w}% of the weight is still open: ${n}.`,
    possible: (p: string, one: string | null) => one ? `You need ${one} (${p}%) on the last part.` : `You need an average of ${p}% on the parts still open.`,
    points: (n: string, p: string) => `${n}: ${p}`,
    impossible: (p: string, best: string) => `Not reachable any more: you would need ${p}%. The best final grade you can still get is ${best}.`,
    secured: 'Already secured: you reach this even with 0 on everything that is left.',
    reached: 'Everything is graded and you reached this target.', missed: 'Everything is graded and the final grade is below this target.', empty: 'Add parts with a weight first.',
    letters: 'Letter grades', lettersNote: 'This scale is a starting point. Every school and lecturer sets their own, so check your syllabus and change the cut-offs here.',
    letterPreset: 'Scale', letter: 'Letter', min: 'From', needed: 'Needed on what is left', addBand: 'Add a letter',
    bad: { blank: 'Every row needs a letter.', range: 'Cut-offs must be numbers from 0 to 100.', duplicate: 'Each letter and each cut-off can be used only once.' },
    short: { impossible: 'Not reachable', secured: 'Secured', reached: 'Reached', missed: 'Missed', empty: '–' } as Record<string, string>,
    reset: 'Reset', gpa: 'Have letter grades for several courses?', gpaLink: 'Work out your GPA',
  },
  id: {
    intro: 'Isi setiap komponen nilai beserta bobotnya untuk melihat nilai sementara, nilai akhir, dan nilai yang masih Anda perlukan. Kosongkan nilai yang belum keluar. Berjalan di browser Anda.',
    preset: 'Mulai dari', parts: 'Komponen nilai', name: 'Komponen', score: 'Nilai', max: 'Maksimal', weight: 'Bobot (%)', add: 'Tambah komponen', remove: (n: string) => `Hapus ${n}`, part: (n: number) => `komponen ${n}`,
    total: 'Total bobot', scale: 'Skalakan ke 100%',
    notHundred: (w: string) => `Total bobot Anda ${w}%, bukan 100%. Hasil di bawah dibagi ${w}%, seolah-olah komponen yang tercantum adalah seluruh nilai. Tambahkan komponen yang kurang, atau skalakan bobotnya.`,
    invalid: (rows: string) => `Baris berikut tidak dihitung karena ada angka yang kosong atau tidak valid: ${rows}. “Maksimal” harus di atas 0; bobot dan nilai tidak boleh negatif.`,
    current: 'Nilai sementara', final: 'Nilai akhir', pending: 'Menunggu komponen yang belum dinilai', noneGraded: 'Belum ada nilai',
    range: (lo: string, hi: string) => `Nilai akhir Anda akan berada di antara ${lo} dan ${hi}.`,
    needTitle: 'Berapa nilai yang saya perlukan?', target: 'Nilai akhir yang diinginkan', targetBad: 'Ketik target dari 0 sampai 100.',
    left: (w: string, n: string) => `Bobot ${w}% belum dinilai: ${n}.`,
    possible: (p: string, one: string | null) => one ? `Anda perlu ${one} (${p}%) di komponen terakhir.` : `Anda perlu rata-rata ${p}% di komponen yang belum dinilai.`,
    points: (n: string, p: string) => `${n}: ${p}`,
    impossible: (p: string, best: string) => `Sudah tidak mungkin tercapai: Anda butuh ${p}%. Nilai akhir tertinggi yang masih bisa diraih adalah ${best}.`,
    secured: 'Sudah aman: target ini tercapai walaupun semua sisa komponen bernilai 0.',
    reached: 'Semua komponen sudah dinilai dan target ini tercapai.', missed: 'Semua komponen sudah dinilai dan nilai akhir di bawah target ini.', empty: 'Tambahkan komponen berbobot dulu.',
    letters: 'Nilai huruf', lettersNote: 'Skala ini hanya titik awal. Setiap kampus, sekolah, dan dosen punya aturan sendiri, jadi cek silabus Anda dan ubah batasnya di sini.',
    letterPreset: 'Skala', letter: 'Huruf', min: 'Mulai dari', needed: 'Perlu di sisa komponen', addBand: 'Tambah huruf',
    bad: { blank: 'Setiap baris perlu huruf.', range: 'Batas nilai harus angka dari 0 sampai 100.', duplicate: 'Setiap huruf dan setiap batas hanya boleh dipakai sekali.' },
    short: { impossible: 'Tidak mungkin', secured: 'Sudah aman', reached: 'Tercapai', missed: 'Tidak tercapai', empty: '–' } as Record<string, string>,
    reset: 'Atur ulang', gpa: 'Punya nilai huruf dari beberapa mata kuliah?', gpaLink: 'Hitung IPK Anda',
  },
};

const STORE = 'gwt:grade-calculator';
let seq = 1;
const key = () => seq++;
const fromPreset = (id: string): Row[] => COMPONENT_PRESETS.find(p => p.id === id)!.rows.map(r => ({ key: key(), name: r.name, score: '', max: '100', weight: String(r.weight) }));
const fromScale = (id: string): BandRow[] => LETTER_SCALES.find(s => s.id === id)!.bands.map(b => ({ key: key(), letter: b.letter, min: String(b.min) }));

export default function GradeCalculator({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en';
  const t = TR[L];
  const uid = useId();
  const firstPreset = L === 'id' ? 'uts-uas' : 'us';
  const firstScale = L === 'id' ? 'id-ab' : 'us-plus';
  const [rows, setRows] = useState<Row[]>(() => fromPreset(firstPreset));
  const [target, setTarget] = useState('80');
  const [bands, setBands] = useState<BandRow[]>(() => fromScale(firstScale));
  const ready = useRef(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || 'null') as { rows: Row[]; target: string; bands: BandRow[] } | null;
      if (s && Array.isArray(s.rows) && Array.isArray(s.bands)) {
        setRows(s.rows.map(r => ({ ...r, key: key() })));
        setBands(s.bands.map(b => ({ ...b, key: key() })));
        setTarget(String(s.target ?? '80'));
      }
    } catch { /* private mode or an old draft */ }
  }, []);
  useEffect(() => {
    if (!ready.current) { ready.current = true; return; }
    try { localStorage.setItem(STORE, JSON.stringify({ rows, target, bands })); } catch { /* private mode */ }
  }, [rows, target, bands]);

  const nf = (n: number) => n.toLocaleString(L === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: 2 });
  const up = (n: number) => nf(Math.ceil(n * 100 - 1e-7) / 100);
  const comps: Component[] = useMemo(() => rows.map(r => ({ name: r.name.trim(), score: parseNum(r.score), max: parseNum(r.max) ?? NaN, weight: parseNum(r.weight) ?? NaN })), [rows]);
  const a = useMemo(() => analyse(comps), [comps]);
  const label = (i: number) => comps[i].name || t.part(i + 1);
  const openIdx = comps.flatMap((c, i) => (c.score === null && c.weight > 0 && !a.invalid.includes(i) ? [i] : []));
  const targetN = parseNum(target);
  const targetOk = targetN !== null && targetN >= 0 && targetN <= 100;
  const need: Needed | null = targetOk ? neededFor(comps, targetN) : null;

  const scale = bands.map(b => ({ letter: b.letter.trim(), min: parseNum(b.min) ?? NaN }));
  const scaleError = validateScale(scale);
  const letter = (p: number | null) => (p === null || scaleError ? null : letterFor(p, scale));

  const setRow = (k: number, patch: Partial<Row>) => setRows(rs => rs.map(r => (r.key === k ? { ...r, ...patch } : r)));
  const setBand = (k: number, patch: Partial<BandRow>) => setBands(bs => bs.map(b => (b.key === k ? { ...b, ...patch } : b)));
  const rescale = () => {
    const w = scaleWeights(comps.filter((_, i) => !a.invalid.includes(i)).map(c => c.weight)).map(v => (L === 'id' ? String(v).replace('.', ',') : String(v)));
    let n = 0;
    setRows(rows.map((r, i) => (a.invalid.includes(i) ? r : { ...r, weight: w[n++] })));
  };
  const pointsOn = (i: number, pct: number) => `${up((pct / 100) * comps[i].max)} / ${nf(comps[i].max)}`;

  const input = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm tabular-nums';
  const select = 'w-full min-w-0 border-2 border-border bg-background px-2 py-2 text-sm';
  const head = 'text-xs font-bold uppercase tracking-wide text-muted-foreground';
  const x = 'flex h-9 items-center justify-center text-muted-foreground hover:text-foreground';

  const card = (title: string, value: number | null, none: string, testId: string, strong: boolean) => (
    <div className={`border-2 border-border p-4 shadow-brutal ${strong ? 'bg-lime-100 text-black dark:bg-lime-900/40 dark:text-white' : 'bg-muted'}`}>
      <div className="text-xs font-bold uppercase tracking-wide">{title}</div>
      <div data-testid={testId} className={value === null ? 'pt-2 text-sm' : 'text-3xl font-black tabular-nums'}>
        {value === null ? none : <>{nf(value)}{letter(value) && ' '}{letter(value) && <span className="text-xl">({letter(value)})</span>}</>}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <section className="space-y-2">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-sm font-black uppercase tracking-wide">{t.parts}</h2>
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
            <label htmlFor={`${uid}-p`} className="font-semibold">{t.preset}</label>
            <select id={`${uid}-p`} value="" onChange={e => { if (e.target.value) setRows(fromPreset(e.target.value)); }} className="min-w-0 max-w-full border-2 border-border bg-background px-2 py-1 text-sm">
              <option value="">…</option>
              {COMPONENT_PRESETS.map(p => <option key={p.id} value={p.id}>{p.name[L]}</option>)}
            </select>
          </div>
        </div>
        <div data-testid="parts" className="space-y-2">
          <div className={`grid grid-cols-[minmax(0,1fr)_3.6rem_4.2rem_4rem_1.5rem] items-end gap-1.5 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_6rem_2rem] sm:gap-2 ${head}`}>
            <span>{t.name}</span><span>{t.score}</span><span className="break-words">{t.max}</span><span>{t.weight}</span><span />
          </div>
          {rows.map((r, i) => (
            <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_3.6rem_4.2rem_4rem_1.5rem] gap-1.5 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_6rem_2rem] sm:gap-2">
              <input aria-label={`${t.name} ${i + 1}`} value={r.name} onChange={e => setRow(r.key, { name: e.target.value })} className={input} />
              <input aria-label={`${t.score} ${i + 1}`} value={r.score} onChange={e => setRow(r.key, { score: e.target.value })} inputMode="decimal" placeholder="–" className={input} />
              <input aria-label={`${t.max} ${i + 1}`} value={r.max} onChange={e => setRow(r.key, { max: e.target.value })} inputMode="decimal" className={input} />
              <input aria-label={`${t.weight} ${i + 1}`} value={r.weight} onChange={e => setRow(r.key, { weight: e.target.value })} inputMode="decimal" className={input} />
              <button onClick={() => setRows(rs => rs.filter(q => q.key !== r.key))} aria-label={t.remove(label(i))} className={x}><X className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setRows(rs => [...rs, { key: key(), name: '', score: '', max: '100', weight: '' }])}><Plus className="h-4 w-4" />{t.add}</Button>
          <Button variant="ghost" onClick={() => { setRows(fromPreset(firstPreset)); setBands(fromScale(firstScale)); setTarget('80'); }}><RotateCcw className="h-4 w-4" />{t.reset}</Button>
          <span data-testid="total-weight" className={`ml-auto text-sm font-bold tabular-nums ${a.weightsOk ? '' : 'text-red-700 dark:text-red-400'}`}>{t.total}: {nf(a.totalWeight)}%</span>
        </div>
        {!a.weightsOk && a.totalWeight > 0 && (
          <div data-testid="weight-warning" className="space-y-2 border-2 border-border bg-yellow-300 p-3 text-sm text-black">
            <p>{t.notHundred(nf(a.totalWeight))}</p>
            <Button variant="secondary" onClick={rescale}><Scale className="h-4 w-4" />{t.scale}</Button>
          </div>
        )}
        {a.invalid.length > 0 && <Alert variant="error">{t.invalid(a.invalid.map(label).join(', '))}</Alert>}
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        {card(t.current, a.current, t.noneGraded, 'current', false)}
        {card(t.final, a.final, t.pending, 'final', true)}
      </div>
      {a.final === null && a.best !== null && a.worst !== null && a.current !== null && <p data-testid="range" className="text-sm">{t.range(nf(a.worst), nf(a.best))}</p>}

      <section className="space-y-3 border-2 border-border p-4">
        <h2 className="text-sm font-black uppercase tracking-wide">{t.needTitle}</h2>
        <div className="max-w-xs space-y-1 text-sm">
          <label htmlFor={`${uid}-t`} className="block font-semibold">{t.target}</label>
          <input id={`${uid}-t`} value={target} onChange={e => setTarget(e.target.value)} inputMode="decimal" className={input} />
        </div>
        {!targetOk && <Alert variant="error">{t.targetBad}</Alert>}
        {need && (
          <div data-testid="needed" className="space-y-1 text-sm">
            {openIdx.length > 0 && <p className="text-muted-foreground">{t.left(nf(a.remainingWeight), openIdx.map(label).join(', '))}</p>}
            <p className="text-lg font-black">
              {need.status === 'possible' ? t.possible(nf(need.rounded!), openIdx.length === 1 ? pointsOn(openIdx[0], need.percent!) : null)
                : need.status === 'impossible' ? t.impossible(nf(need.rounded!), nf(a.best!))
                  : t[need.status]}
            </p>
            {need.status === 'possible' && openIdx.length > 1 && (
              <ul className="list-inside list-disc">{openIdx.map(i => <li key={i}>{t.points(label(i), pointsOn(i, need.percent!))}</li>)}</ul>
            )}
          </div>
        )}
      </section>

      <section className="space-y-3 border-2 border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black uppercase tracking-wide">{t.letters}</h2>
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <label htmlFor={`${uid}-s`} className="font-semibold">{t.letterPreset}</label>
            <select id={`${uid}-s`} value="" onChange={e => { if (e.target.value) setBands(fromScale(e.target.value)); }} className={select}>
              <option value="">…</option>
              {LETTER_SCALES.map(s => <option key={s.id} value={s.id}>{s.name[L]}</option>)}
            </select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{t.lettersNote}</p>
        {scaleError && <Alert variant="error">{t.bad[scaleError]}</Alert>}
        <div data-testid="letters" className="space-y-1.5">
          <div className={`grid grid-cols-[4rem_4.5rem_minmax(0,1fr)_1.5rem] items-end gap-2 ${head}`}><span>{t.letter}</span><span>{t.min}</span><span>{t.needed}</span><span /></div>
          {bands.map((b, i) => {
            const n = Number.isFinite(scale[i].min) ? neededFor(comps, scale[i].min) : null;
            return (
              <div key={b.key} data-letter={b.letter} className="grid grid-cols-[4rem_4.5rem_minmax(0,1fr)_1.5rem] items-center gap-2 text-sm">
                <input aria-label={`${t.letter} ${i + 1}`} value={b.letter} maxLength={4} onChange={e => setBand(b.key, { letter: e.target.value })} className={input} />
                <input aria-label={`${t.min} ${i + 1}`} value={b.min} onChange={e => setBand(b.key, { min: e.target.value })} inputMode="decimal" className={input} />
                <span className="tabular-nums">{!n ? '–' : n.status === 'possible' ? `${nf(n.rounded!)}%` : t.short[n.status]}</span>
                <button onClick={() => setBands(bs => bs.filter(q => q.key !== b.key))} aria-label={t.remove(b.letter)} className={x}><X className="h-4 w-4" /></button>
              </div>
            );
          })}
        </div>
        <Button variant="secondary" onClick={() => setBands(bs => [...bs, { key: key(), letter: '', min: '' }])}><Plus className="h-4 w-4" />{t.addBand}</Button>
      </section>

      <p className="text-sm">{t.gpa} <a href={localizePath('/tools/gpa-calculator', lang)} className="font-bold underline">{t.gpaLink}</a></p>
    </div>
  );
}
