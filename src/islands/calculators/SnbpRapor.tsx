import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ClipboardPaste, Plus, RotateCcw, TrendingDown, TrendingUp, Minus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import {
  averages, parsePaste, parseScore, quota, rankCheck, trend, QUOTA_PERCENT, ERAPOR_BONUS, SNBP_DATES, SOURCES, type Accreditation, type Subject,
} from '@/tools/calculators/snbp.lib';
import { formatGregorian } from '@/tools/calculators/hijri.lib';
import { localizePath, type Lang } from '@/i18n/config';

interface Row { key: number; name: string; scores: string[]; support: boolean }

const TR = {
  en: {
    intro: 'Enter your report card (rapor) scores to see your average per semester, per subject and overall, then check how many students your school may put forward for SNBP 2027. Runs in your browser.',
    unofficial: 'Not an SNPMB service. It cannot tell you your chance of being admitted, and no “safe score” exists: each PTN sets its own weights and does not publish them.',
    length: 'Length of school', y3: 'SMA / MA / SMK, 3 years (semesters 1–5)', y4: 'SMK, 4 years (semesters 1–7)',
    scores: 'Report card scores', subject: 'Subject', sem: (n: number) => `Sem ${n}`, semLong: 'Semester', add: 'Add a subject', remove: (n: string) => `Remove ${n}`, reset: 'Clear all',
    blank: 'Leave a cell empty when the subject was not taught that semester. Empty cells are not counted.',
    paste: 'Paste from a spreadsheet', pasteHint: 'Copy rows from Excel or Google Sheets: subject name first, then one score per semester. This replaces the table.', pastePh: 'Matematika\t85\t86\t87\t88\t90', apply: 'Use these rows', cancel: 'Cancel',
    pasted: (n: number) => `${n} subjects read.`, skipped: (s: string) => `Lines not read: ${s}`, badCells: (n: number) => `${n} cells were not a score from 0 to 100 and were left empty.`, extra: (n: number) => `${n} scores past the last semester were ignored.`, pasteNone: 'No subject with scores found in that text.',
    badScore: 'Scores marked in red are not between 0 and 100 and are not counted.',
    overall: 'Average of all subjects and semesters', noScores: 'Type your scores to see the averages.', perSem: 'Average per semester',
    cells: (n: number) => `${n} scores counted`, emptyCells: (n: number) => `${n} empty`,
    trend: { up: (c: string, a: number, b: number) => `Up ${c} points from semester ${a} to semester ${b}`, down: (c: string, a: number, b: number) => `Down ${c} points from semester ${a} to semester ${b}`, flat: (_: string, a: number, b: number) => `About the same from semester ${a} to semester ${b}` },
    support: 'Supporting subject', supportTitle: 'Supporting subjects for your programme', supportHint: 'Tick up to two. SNBP weighs the average of all subjects at 50% or more; the rest can include at most two supporting subjects, a portfolio or achievements. The exact split is up to each PTN.', supportAvg: (n: string) => `Average of ${n}`,
    quotaTitle: 'School quota and your rank', students: 'Final-year students at your school', accred: 'School accreditation', other: 'C and others', erapor: `School completes PDSS with e-Rapor (+${ERAPOR_BONUS}%)`, rank: 'Your rank at school (optional)',
    slots: 'Eligible students', of: (p: number, n: string) => `${p}% of ${n} students`,
    rounded: (x: string) => `The exact figure is ${x}. SNPMB does not publish how it rounds, so this is rounded down. Your school sees its official quota in the SNPMB portal from 29 December 2026.`,
    official: 'Your school sees its official quota in the SNPMB portal from 29 December 2026.',
    inside: (g: number) => g ? `Your rank is within the quota, with ${g} places to spare.` : 'Your rank is the last place within the quota.', outside: (g: number) => `Your rank is ${g} ${g === 1 ? 'place' : 'places'} outside the quota.`,
    insideNote: 'Being within the quota makes you eligible to register. It says nothing about being admitted.',
    outsideNote: 'Places can open up when higher-ranked students have no complete TKA scores or step back; ask your school.',
    badRank: 'Your rank must be a whole number from 1 to the number of students.', badStudents: 'Type the number of students as a whole number.',
    rankHint: 'Schools rank students on the average of all subjects over every semester except the last, and may add achievements as a criterion.',
    tka: 'You also need complete TKA (Tes Kemampuan Akademik) scores to be eligible.', datesTitle: 'SNBP 2027 dates', timeNote: 'Every step opens and closes at 15.00 WIB.', source: 'Source: snpmb.id,', rules: 'rules', dates: 'dates', checked: 'read on 25 December 2026. Check there before you register.',
    dateNames: { quota: 'School quota announced', dispute: 'Quota objections', pdss: 'Schools fill in PDSS', account: 'Student SNPMB account', register: 'SNBP registration', result: 'SNBP results' },
    grade: 'Want to work out one subject from tasks and exams?', gradeLink: 'Open the grade calculator',
  },
  id: {
    intro: 'Isi nilai rapor untuk melihat rata-rata per semester, per mata pelajaran, dan keseluruhan, lalu cek berapa siswa yang bisa didaftarkan sekolah Anda ke SNBP 2027. Berjalan di browser Anda.',
    unofficial: 'Bukan layanan resmi SNPMB. Tool ini tidak bisa menghitung peluang lolos, dan “nilai aman” tidak ada: setiap PTN menetapkan bobotnya sendiri dan tidak memublikasikannya.',
    length: 'Lama sekolah', y3: 'SMA / MA / SMK 3 tahun (semester 1–5)', y4: 'SMK 4 tahun (semester 1–7)',
    scores: 'Nilai rapor', subject: 'Mata pelajaran', sem: (n: number) => `Smt ${n}`, semLong: 'Semester', add: 'Tambah mata pelajaran', remove: (n: string) => `Hapus ${n}`, reset: 'Kosongkan',
    blank: 'Kosongkan kolom kalau mata pelajaran itu tidak diajarkan di semester tersebut. Kolom kosong tidak ikut dihitung.',
    paste: 'Tempel dari spreadsheet', pasteHint: 'Salin baris dari Excel atau Google Sheets: nama mata pelajaran dulu, lalu satu nilai per semester. Isi tabel akan diganti.', pastePh: 'Matematika\t85\t86\t87\t88\t90', apply: 'Pakai data ini', cancel: 'Batal',
    pasted: (n: number) => `${n} mata pelajaran terbaca.`, skipped: (s: string) => `Baris yang tidak terbaca: ${s}`, badCells: (n: number) => `${n} kolom bukan nilai 0 sampai 100 dan dikosongkan.`, extra: (n: number) => `${n} nilai setelah semester terakhir diabaikan.`, pasteNone: 'Tidak ada mata pelajaran dengan nilai di teks itu.',
    badScore: 'Nilai yang ditandai merah tidak berada di antara 0 dan 100 dan tidak dihitung.',
    overall: 'Rata-rata semua mata pelajaran dan semester', noScores: 'Isi nilai untuk melihat rata-ratanya.', perSem: 'Rata-rata per semester',
    cells: (n: number) => `${n} nilai dihitung`, emptyCells: (n: number) => `${n} kosong`,
    trend: { up: (c: string, a: number, b: number) => `Naik ${c} poin dari semester ${a} ke semester ${b}`, down: (c: string, a: number, b: number) => `Turun ${c} poin dari semester ${a} ke semester ${b}`, flat: (_: string, a: number, b: number) => `Relatif tetap dari semester ${a} ke semester ${b}` },
    support: 'Mapel pendukung', supportTitle: 'Mata pelajaran pendukung prodi', supportHint: 'Centang paling banyak dua. SNBP memberi bobot minimal 50% pada rata-rata semua mata pelajaran; sisanya bisa memuat paling banyak dua mata pelajaran pendukung, portofolio, atau prestasi. Pembagian persisnya ditentukan setiap PTN.', supportAvg: (n: string) => `Rata-rata ${n}`,
    quotaTitle: 'Kuota sekolah dan peringkat Anda', students: 'Jumlah siswa kelas terakhir di sekolah', accred: 'Akreditasi sekolah', other: 'C dan lainnya', erapor: `Sekolah mengisi PDSS dengan e-Rapor lengkap (+${ERAPOR_BONUS}%)`, rank: 'Peringkat Anda di sekolah (opsional)',
    slots: 'Siswa eligible', of: (p: number, n: string) => `${p}% dari ${n} siswa`,
    rounded: (x: string) => `Angka persisnya ${x}. SNPMB tidak memublikasikan cara pembulatannya, jadi di sini dibulatkan ke bawah. Kuota resmi bisa dilihat sekolah di portal SNPMB mulai 29 Desember 2026.`,
    official: 'Kuota resmi bisa dilihat sekolah di portal SNPMB mulai 29 Desember 2026.',
    inside: (g: number) => g ? `Peringkat Anda masuk kuota, masih ada ${g} tempat di bawah Anda.` : 'Peringkat Anda tepat di tempat terakhir dalam kuota.', outside: (g: number) => `Peringkat Anda berada ${g} tempat di luar kuota.`,
    insideNote: 'Masuk kuota berarti Anda bisa mendaftar (eligible). Ini tidak menunjukkan apakah Anda akan diterima.',
    outsideNote: 'Tempat bisa terbuka kalau siswa di atas Anda tidak punya nilai TKA lengkap atau mengundurkan diri; tanyakan ke sekolah.',
    badRank: 'Peringkat harus bilangan bulat dari 1 sampai jumlah siswa.', badStudents: 'Ketik jumlah siswa dalam bilangan bulat.',
    rankHint: 'Sekolah memeringkat siswa dari rata-rata semua mata pelajaran di semua semester kecuali semester terakhir, dan boleh menambahkan prestasi sebagai kriteria.',
    tka: 'Agar eligible, Anda juga harus punya nilai TKA (Tes Kemampuan Akademik) yang lengkap.', datesTitle: 'Jadwal SNBP 2027', timeNote: 'Setiap tahap dibuka dan ditutup pukul 15.00 WIB.', source: 'Sumber: snpmb.id,', rules: 'ketentuan', dates: 'jadwal', checked: 'dibaca pada 25 Desember 2026. Cek lagi di sana sebelum mendaftar.',
    dateNames: { quota: 'Pengumuman kuota sekolah', dispute: 'Masa sanggah kuota', pdss: 'Sekolah mengisi PDSS', account: 'Registrasi akun SNPMB siswa', register: 'Pendaftaran SNBP', result: 'Pengumuman hasil SNBP' },
    grade: 'Mau menghitung nilai satu mata pelajaran dari tugas dan ujian?', gradeLink: 'Buka kalkulator nilai akhir',
  },
};

const STORE = 'gwt:snbp-rapor';
const DEFAULT_SUBJECTS = ['Pendidikan Agama', 'Pendidikan Pancasila', 'Bahasa Indonesia', 'Matematika', 'Bahasa Inggris', 'Sejarah'];
let seq = 1;
const row = (name = '', scores: string[] = [], support = false): Row => ({ key: seq++, name, scores: Array.from({ length: 7 }, (_, i) => scores[i] ?? ''), support });

export default function SnbpRapor({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en';
  const t = TR[L];
  const uid = useId();
  const [semesters, setSemesters] = useState<5 | 7>(5);
  const [rows, setRows] = useState<Row[]>(() => DEFAULT_SUBJECTS.map(n => row(n)));
  const [students, setStudents] = useState('');
  const [accred, setAccred] = useState<Accreditation>('A');
  const [eRapor, setERapor] = useState(false);
  const [rank, setRank] = useState('');
  const [pasting, setPasting] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteMsg, setPasteMsg] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const ready = useRef(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (s && Array.isArray(s.rows)) {
        setRows(s.rows.map((r: Row) => row(r.name, r.scores, !!r.support)));
        setSemesters(s.semesters === 7 ? 7 : 5);
        setStudents(String(s.students ?? '')); setRank(String(s.rank ?? '')); setERapor(!!s.eRapor);
        if (['A', 'B', 'C'].includes(s.accred)) setAccred(s.accred);
      }
    } catch { /* private mode or an old draft */ }
  }, []);
  useEffect(() => {
    if (!ready.current) { ready.current = true; return; }
    try { localStorage.setItem(STORE, JSON.stringify({ rows, semesters, students, rank, accred, eRapor })); } catch { /* private mode */ }
  }, [rows, semesters, students, rank, accred, eRapor]);

  const nf = (n: number, d = 2) => n.toLocaleString(L === 'id' ? 'id-ID' : 'en-US', { minimumFractionDigits: 0, maximumFractionDigits: d });
  const parsed = useMemo(() => rows.map(r => r.scores.map(parseScore)), [rows]);
  const subjects: Subject[] = useMemo(() => rows.map((r, i) => ({ name: r.name.trim(), scores: parsed[i].map(v => (Number.isNaN(v) ? null : v)) })), [rows, parsed]);
  const avg = useMemo(() => averages(subjects, semesters), [subjects, semesters]);
  const tr = trend(avg.semesters);
  const hasBad = parsed.some(p => p.slice(0, semesters).some(v => Number.isNaN(v)));
  const supportRows = rows.flatMap((r, i) => (r.support ? [i] : []));
  const supportAvg = supportRows.length ? averages(supportRows.map(i => subjects[i]), semesters).overall : null;

  const nStudents = /^\d{1,5}$/.test(students.trim()) ? Number(students) : null;
  const q = nStudents ? quota(nStudents, accred, eRapor) : null;
  const rc = q && rank.trim() ? rankCheck(Number(rank), nStudents!, q.slots) : null;

  const setScore = (k: number, i: number, v: string) => setRows(rs => rs.map(r => (r.key === k ? { ...r, scores: r.scores.map((x, j) => (j === i ? v : x)) } : r)));
  const applyPaste = () => {
    const p = parsePaste(pasteText, semesters);
    if (!p.subjects.length) { setPasteMsg({ ok: false, lines: [t.pasteNone] }); return; }
    setRows(p.subjects.map(s => row(s.name, s.scores.map(v => (v === null ? '' : L === 'id' ? String(v).replace('.', ',') : String(v))))));
    setPasteMsg({ ok: true, lines: [t.pasted(p.subjects.length), ...(p.badCells ? [t.badCells(p.badCells)] : []), ...(p.extraCells ? [t.extra(p.extraCells)] : []), ...(p.skipped.length ? [t.skipped(p.skipped.slice(0, 5).join(' · '))] : [])] });
    setPasting(false); setPasteText('');
  };
  const day = (iso: string) => { const [year, month, d] = iso.split('-').map(Number); return formatGregorian({ year, month, day: d }, L); };

  const input = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm tabular-nums';
  const h2 = 'text-sm font-black uppercase tracking-wide';
  const cols = { gridTemplateColumns: `repeat(${semesters}, minmax(0, 1fr))` };
  const range = Array.from({ length: semesters }, (_, i) => i);
  const TrendIcon = tr?.dir === 'up' ? TrendingUp : tr?.dir === 'down' ? TrendingDown : Minus;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <p data-testid="disclaimer" className="border-2 border-border bg-yellow-300 p-3 text-sm text-black">{t.unofficial}</p>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className={h2}>{t.scores}</h2>
          <div className="min-w-0 space-y-1 text-sm">
            <label htmlFor={`${uid}-len`} className="block font-semibold">{t.length}</label>
            <select id={`${uid}-len`} value={semesters} onChange={e => setSemesters(e.target.value === '7' ? 7 : 5)} className="w-full border-2 border-border bg-background px-2 py-2 text-sm">
              <option value={5}>{t.y3}</option><option value={7}>{t.y4}</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => { setPasting(p => !p); setPasteMsg(null); }}><ClipboardPaste className="h-4 w-4" />{t.paste}</Button>
          <Button variant="ghost" onClick={() => { setRows(DEFAULT_SUBJECTS.map(n => row(n))); setPasteMsg(null); }}><RotateCcw className="h-4 w-4" />{t.reset}</Button>
        </div>
        {pasting && (
          <div className="space-y-2 border-2 border-border p-3 text-sm">
            <label htmlFor={`${uid}-paste`} className="block">{t.pasteHint}</label>
            <textarea id={`${uid}-paste`} value={pasteText} onChange={e => setPasteText(e.target.value)} rows={6} placeholder={t.pastePh} className={`${input} font-mono`} />
            <div className="flex flex-wrap gap-2"><Button onClick={applyPaste}>{t.apply}</Button><Button variant="ghost" onClick={() => setPasting(false)}>{t.cancel}</Button></div>
          </div>
        )}
        {pasteMsg && <Alert variant={pasteMsg.ok ? 'success' : 'error'}>{pasteMsg.lines.map(l => <p key={l}>{l}</p>)}</Alert>}
        <p className="text-xs text-muted-foreground">{t.blank}</p>
        {hasBad && <Alert variant="error">{t.badScore}</Alert>}

        <ul data-testid="subjects" className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.key} className="grid gap-1.5 border-2 border-border p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] sm:items-end">
              <div className="flex min-w-0 items-center gap-2">
                <input aria-label={`${t.subject} ${i + 1}`} value={r.name} onChange={e => setRows(rs => rs.map(x => (x.key === r.key ? { ...x, name: e.target.value } : x)))} placeholder={t.subject} className={`${input} font-semibold`} />
                <span data-testid={`subject-avg-${i + 1}`} className="w-12 shrink-0 text-right text-sm font-black tabular-nums">{avg.subjects[i] === null ? '–' : nf(avg.subjects[i]!)}</span>
                <button onClick={() => setRows(rs => rs.filter(x => x.key !== r.key))} aria-label={t.remove(r.name || `${t.subject} ${i + 1}`)} className="shrink-0 p-1 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
              </div>
              <div className="grid gap-1" style={cols}>
                {range.map(j => (
                  <div key={j} className="min-w-0">
                    <span className="block text-center text-[11px] text-muted-foreground" aria-hidden="true">{t.sem(j + 1)}</span>
                    <input aria-label={`${r.name || `${t.subject} ${i + 1}`}, ${t.semLong} ${j + 1}`} value={r.scores[j]} onChange={e => setScore(r.key, j, e.target.value)} inputMode="decimal"
                      aria-invalid={Number.isNaN(parsed[i][j])} className={`w-full min-w-0 border-2 px-1 py-2 text-center text-sm tabular-nums ${Number.isNaN(parsed[i][j]) ? 'border-red-600 bg-red-100 text-black' : 'border-border bg-muted'}`} />
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <Button variant="secondary" onClick={() => setRows(rs => [...rs, row()])}><Plus className="h-4 w-4" />{t.add}</Button>
      </section>

      {avg.overall === null ? <p className="text-sm text-muted-foreground">{t.noScores}</p> : (
        <section className="space-y-3">
          <div className="border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
            <div className="text-xs font-bold uppercase tracking-wide">{t.overall}</div>
            <div data-testid="overall" className="text-4xl font-black tabular-nums">{nf(avg.overall)}</div>
            <div className="text-xs">{t.cells(avg.filled)}{avg.empty > 0 && ` · ${t.emptyCells(avg.empty)}`}</div>
          </div>
          <div className="space-y-2 border-2 border-border p-3">
            <h3 className="text-xs font-bold uppercase tracking-wide">{t.perSem}</h3>
            <dl data-testid="semesters" className="grid gap-1 text-center" style={cols}>
              {avg.semesters.map((v, i) => <div key={i}><dt className="text-[11px] text-muted-foreground">{t.sem(i + 1)}</dt><dd className="text-base font-black tabular-nums sm:text-lg">{v === null ? '–' : nf(v)}</dd></div>)}
            </dl>
            {tr && <p data-testid="trend" className="flex items-center gap-2 text-sm font-semibold"><TrendIcon className="h-4 w-4 shrink-0" />{t.trend[tr.dir](nf(Math.abs(tr.change)), tr.from, tr.to)}</p>}
          </div>
          <div className="space-y-2 border-2 border-border p-3 text-sm">
            <h3 className="text-xs font-bold uppercase tracking-wide">{t.supportTitle}</h3>
            <p className="text-xs text-muted-foreground">{t.supportHint}</p>
            <div role="group" aria-label={t.supportTitle} className="flex flex-wrap gap-x-4 gap-y-1">
              {rows.map((r, i) => r.name.trim() && avg.subjects[i] !== null && (
                <label key={r.key} className="flex items-center gap-1.5">
                  <input type="checkbox" checked={r.support} disabled={!r.support && supportRows.length >= 2} onChange={e => setRows(rs => rs.map(x => (x.key === r.key ? { ...x, support: e.target.checked } : x)))} />{r.name}
                </label>
              ))}
            </div>
            {supportAvg !== null && <p data-testid="support-avg">{t.supportAvg(supportRows.map(i => rows[i].name).join(' + '))}: <b className="tabular-nums">{nf(supportAvg)}</b></p>}
          </div>
        </section>
      )}

      <section className="space-y-3 border-2 border-border p-4">
        <h2 className={h2}>{t.quotaTitle}</h2>
        <div className="grid gap-3 text-sm sm:grid-cols-3 sm:items-end">
          <div className="space-y-1"><label htmlFor={`${uid}-n`} className="block font-semibold">{t.students}</label>
            <input id={`${uid}-n`} value={students} onChange={e => setStudents(e.target.value)} inputMode="numeric" className={input} /></div>
          <div className="space-y-1"><label htmlFor={`${uid}-a`} className="block font-semibold">{t.accred}</label>
            <select id={`${uid}-a`} value={accred} onChange={e => setAccred(e.target.value as Accreditation)} className="w-full border-2 border-border bg-background px-2 py-2 text-sm">
              {(['A', 'B', 'C'] as const).map(k => <option key={k} value={k}>{k === 'C' ? t.other : k} ({QUOTA_PERCENT[k]}%)</option>)}
            </select></div>
          <div className="space-y-1"><label htmlFor={`${uid}-r`} className="block font-semibold">{t.rank}</label>
            <input id={`${uid}-r`} value={rank} onChange={e => setRank(e.target.value)} inputMode="numeric" className={input} /></div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={eRapor} onChange={e => setERapor(e.target.checked)} />{t.erapor}</label>
        {students.trim() && !nStudents && <Alert variant="error">{t.badStudents}</Alert>}
        {q && (
          <div className="space-y-2 text-sm">
            <p><span className="block text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.slots}</span><span data-testid="slots" className="text-3xl font-black tabular-nums">{nf(q.slots)}</span> <span>({t.of(q.percent, nf(nStudents!))})</span></p>
            <p className="text-xs text-muted-foreground">{Number.isInteger(q.exact) ? t.official : t.rounded(nf(q.exact))}</p>
          </div>
        )}
        {rc && (rc.status === 'invalid' ? <Alert variant="error">{t.badRank}</Alert> : (
          <div data-testid="rank" className={`border-2 border-border p-3 text-sm text-black ${rc.status === 'inside' ? 'bg-green-300' : 'bg-orange-300'}`}>
            <p className="font-bold">{rc.status === 'inside' ? t.inside(rc.gap) : t.outside(rc.gap)}</p>
            <p>{rc.status === 'inside' ? t.insideNote : t.outsideNote}</p>
          </div>
        ))}
        <p className="text-sm">{t.rankHint} <b>{t.tka}</b></p>
      </section>

      <section className="space-y-2 border-2 border-border p-4">
        <h2 className={h2}>{t.datesTitle}</h2>
        <dl data-testid="dates" className="divide-y divide-border text-sm">
          {SNBP_DATES.map(d => (
            <div key={d.id} className={`flex flex-wrap justify-between gap-x-4 py-1.5 ${d.id === 'register' || d.id === 'result' ? 'font-bold' : ''}`}><dt>{t.dateNames[d.id]}</dt><dd className="tabular-nums">{day(d.from)}{d.to && ` – ${day(d.to)}`}</dd></div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">{t.timeNote} {t.source} <a className="underline" href={SOURCES.rules} target="_blank" rel="noopener noreferrer">{t.rules}</a>, <a className="underline" href={SOURCES.dates} target="_blank" rel="noopener noreferrer">{t.dates}</a>; {t.checked}</p>
      </section>

      <p className="text-sm">{t.grade} <a href={localizePath('/tools/grade-calculator', lang)} className="font-bold underline">{t.gradeLink}</a></p>
    </div>
  );
}
