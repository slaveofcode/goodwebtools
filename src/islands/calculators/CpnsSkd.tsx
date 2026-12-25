import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Flag, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { parseFigure } from '@/tools/calculators/cpns-tiu.lib';
import {
  BANK_VERSION, PRACTICE_COUNT, SECTIONS, SKD, TRACKS, buildExam, clock, judge, minutesFor, pointsFor, readSaved, scoreExam, secondsLeft, type Question, type Saved, type Section, type TrackId,
} from '@/tools/calculators/cpns.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    intro: 'Practise the SKD of the CPNS selection: 110 questions in 100 minutes with the 2026 scoring and passing grades, or ten questions of one section with the answer explained straight away.',
    disclaimer: 'Practice only. This is not an official test and has no connection with BKN or KemenPANRB. All questions were written for this site; they are not real or leaked test questions, and your score here does not predict your real one.',
    idOnly: 'The questions and explanations are in Indonesian, because the real test is.',
    track: 'Selection track', tracks: { umum: 'General', cumlaude: 'Cum laude or diaspora', disabilitas: 'Disability', papua: 'Papua' } as Record<TrackId, string>,
    blind: 'I am blind or have low vision (130 minutes)', need: 'To pass', atLeast: (n: number) => `at least ${n}`, total: 'Total',
    names: { twk: 'TWK', tiu: 'TIU', tkp: 'TKP' } as Record<Section, string>,
    long: { twk: 'Civic knowledge', tiu: 'General intelligence', tkp: 'Personal characteristics' } as Record<Section, string>,
    full: 'Full test', fullHint: (m: number) => `110 questions, ${m} minutes. The clock keeps running if you close the page.`, startFull: 'Start full test',
    practice: 'Short practice', practiceHint: '10 questions, no clock, answers explained at once.', startPractice: (s: string) => `Practise ${s}`,
    question: (n: number, of: number) => `Question ${n} of ${of}`, left: 'Time left', answered: (n: number, of: number) => `${n} of ${of} answered`,
    prev: 'Previous', next: 'Next', flag: 'Flag as unsure', unflag: 'Remove flag', nav: 'Question list', finish: 'Finish test', finishPractice: 'See result',
    confirm: (blank: number, flags: number) => `${blank ? `${blank} ${blank === 1 ? 'question is' : 'questions are'} still blank. ` : 'Every question is answered. '}${flags ? `${flags} flagged. ` : ''}Finish now? You cannot change your answers afterwards.`,
    yes: 'Yes, finish', no: 'Keep working', quit: 'Stop and discard', quitAsk: 'Discard this test? Your answers will be lost.', quitYes: 'Yes, discard',
    legend: ['Answered', 'Flagged', 'Blank'], stateAnswered: 'answered', stateFlagged: 'flagged', stateBlank: 'blank', stateRight: 'full marks', stateLess: 'not full marks',
    timeUp: 'Time ran out, so your answers were submitted automatically.', result: 'Your result', pass: 'Above the passing grade', fail: 'Below the passing grade', verdictFor: (t: string) => `for the ${t} track`,
    passNote: 'Meeting the passing grade is only the first step: applicants are then ranked per position.', section: 'Section', score: 'Score', min: 'Minimum', done: 'Answered', max: 'of',
    points: (p: number) => `${p} ${p === 1 ? 'point' : 'points'}`, right: 'Right answer', best: 'Best answer', yours: 'Your answer', blank: 'Blank', explain: 'Explanation', source: 'Source',
    review: 'Review', filter: 'Show', filters: { missed: 'Below full marks', all: 'All questions', twk: 'TWK', tiu: 'TIU', tkp: 'TKP' }, none: 'Nothing to show: every question here got full marks.',
    again: 'New test', practiceScore: (p: number, m: number) => `${p} of ${m} points`, correctNow: 'Correct.', wrongNow: 'Not quite.', tkpNow: (p: number) => `This option is worth ${p} of 5 points.`,
    tkpNote: 'The official TKP key is not public. The 1 to 5 points here are our own judgement, for practice.', choice: 'Option', figures: 'Figures',
    rules: 'Where the rules come from', rulesText: `Number of questions, time, points and passing grades follow ${SKD.decree} for the 2026 selection. Rules can change every year, so check the announcement of the selection you apply for.`, rulesLink: 'Decree (PDF, menpan.go.id)',
    fig: { arrow: 'arrow', flag: 'flag', poly: (n: number) => `shape with ${n} sides`, turn: (d: number) => `turned ${d} degrees clockwise`, solid: 'filled', open: 'outline only', dots: (n: number) => `${n} ${n === 1 ? 'dot' : 'dots'}`, mirror: 'mirrored', missing: 'missing figure' },
  },
  id: {
    intro: 'Latihan SKD CPNS: 110 soal dalam 100 menit dengan penilaian dan nilai ambang batas 2026, atau sepuluh soal per bagian yang langsung dibahas.',
    disclaimer: 'Hanya untuk latihan. Ini bukan tes resmi dan tidak berafiliasi dengan BKN maupun KemenPANRB. Semua soal ditulis khusus untuk situs ini, bukan soal asli atau bocoran, dan skor di sini tidak memprediksi skor ujian Anda.',
    idOnly: '',
    track: 'Jalur formasi', tracks: { umum: 'Umum', cumlaude: 'Cumlaude atau diaspora', disabilitas: 'Disabilitas', papua: 'Putra/putri Papua' } as Record<TrackId, string>,
    blind: 'Saya penyandang disabilitas sensorik netra (130 menit)', need: 'Syarat lulus ambang batas', atLeast: (n: number) => `minimal ${n}`, total: 'Total',
    names: { twk: 'TWK', tiu: 'TIU', tkp: 'TKP' } as Record<Section, string>,
    long: { twk: 'Tes Wawasan Kebangsaan', tiu: 'Tes Intelegensia Umum', tkp: 'Tes Karakteristik Pribadi' } as Record<Section, string>,
    full: 'Simulasi penuh', fullHint: (m: number) => `110 soal, ${m} menit. Waktu tetap berjalan walaupun halaman ditutup.`, startFull: 'Mulai simulasi penuh',
    practice: 'Latihan singkat', practiceHint: '10 soal, tanpa batas waktu, langsung dibahas.', startPractice: (s: string) => `Latihan ${s}`,
    question: (n: number, of: number) => `Soal ${n} dari ${of}`, left: 'Sisa waktu', answered: (n: number, of: number) => `${n} dari ${of} terjawab`,
    prev: 'Sebelumnya', next: 'Berikutnya', flag: 'Tandai ragu-ragu', unflag: 'Hapus tanda ragu', nav: 'Daftar soal', finish: 'Selesai ujian', finishPractice: 'Lihat hasil',
    confirm: (blank: number, flags: number) => `${blank ? `Masih ada ${blank} soal kosong. ` : 'Semua soal sudah terjawab. '}${flags ? `${flags} soal ditandai ragu-ragu. ` : ''}Selesaikan sekarang? Jawaban tidak dapat diubah lagi setelah ini.`,
    yes: 'Ya, selesai', no: 'Lanjut mengerjakan', quit: 'Hentikan dan hapus', quitAsk: 'Hapus simulasi ini? Jawaban Anda akan hilang.', quitYes: 'Ya, hapus',
    legend: ['Terjawab', 'Ragu-ragu', 'Kosong'], stateAnswered: 'terjawab', stateFlagged: 'ragu-ragu', stateBlank: 'kosong', stateRight: 'nilai penuh', stateLess: 'belum nilai penuh',
    timeUp: 'Waktu habis, jadi jawaban Anda dikumpulkan otomatis.', result: 'Hasil Anda', pass: 'Memenuhi nilai ambang batas', fail: 'Belum memenuhi nilai ambang batas', verdictFor: (t: string) => `untuk jalur ${t}`,
    passNote: 'Memenuhi ambang batas baru langkah pertama: peserta masih diperingkat per formasi.', section: 'Bagian', score: 'Skor', min: 'Minimal', done: 'Terjawab', max: 'dari',
    points: (p: number) => `${p} poin`, right: 'Jawaban benar', best: 'Jawaban terbaik', yours: 'Jawaban Anda', blank: 'Kosong', explain: 'Pembahasan', source: 'Sumber',
    review: 'Pembahasan', filter: 'Tampilkan', filters: { missed: 'Belum nilai penuh', all: 'Semua soal', twk: 'TWK', tiu: 'TIU', tkp: 'TKP' }, none: 'Tidak ada yang perlu ditampilkan: semua soal di sini mendapat nilai penuh.',
    again: 'Simulasi baru', practiceScore: (p: number, m: number) => `${p} dari ${m} poin`, correctNow: 'Benar.', wrongNow: 'Belum tepat.', tkpNow: (p: number) => `Pilihan ini bernilai ${p} dari 5 poin.`,
    tkpNote: 'Kunci resmi TKP tidak dipublikasikan. Poin 1 sampai 5 di sini adalah penilaian kami sendiri untuk latihan.', choice: 'Pilihan', figures: 'Gambar',
    rules: 'Dasar aturannya', rulesText: `Jumlah soal, waktu, poin, dan nilai ambang batas mengikuti ${SKD.decree} untuk seleksi 2026. Aturan bisa berubah setiap tahun, jadi periksa pengumuman seleksi yang Anda ikuti.`, rulesLink: 'Keputusan menteri (PDF, menpan.go.id)',
    fig: { arrow: 'panah', flag: 'bendera', poly: (n: number) => `segi-${n}`, turn: (d: number) => `diputar ${d} derajat searah jarum jam`, solid: 'terisi', open: 'garis tepi saja', dots: (n: number) => `${n} titik`, mirror: 'dicerminkan', missing: 'gambar yang dicari' },
  },
};
type T = (typeof TR)['en'];

const STORE = 'gwt:cpns-skd';
const DECREE_URL = 'https://data-jdih.menpan.go.id/dokumen/2026kepmenpanrb674.pdf';
const LETTERS = 'ABCDE';

const SHAPES = { arrow: '32,8 50,28 39,28 39,54 25,54 25,28 14,28', flag: '20,8 50,20 26,32 26,56 20,56' };
const polygon = (n: number) => Array.from({ length: n }, (_, i) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return `${(32 + 25 * Math.cos(a)).toFixed(1)},${(33 + 25 * Math.sin(a)).toFixed(1)}`;
}).join(' ');

function Figure({ code, t }: { code: string; t: T }) {
  if (code === '?') return <span role="img" aria-label={t.fig.missing} className="flex h-20 w-16 items-center justify-center border-2 border-dashed border-border text-2xl font-black">?</span>;
  const f = parseFigure(code);
  const sides = f.shape.startsWith('poly') ? Number(f.shape.slice(4)) : 0;
  const label = [
    sides ? t.fig.poly(sides) : t.fig[f.shape as 'arrow' | 'flag'], !sides && (f.solid ? t.fig.solid : t.fig.open), f.mirror && t.fig.mirror, !sides && t.fig.turn(f.turn), f.dots > 0 && t.fig.dots(f.dots),
  ].filter(Boolean).join(', ');
  return (
    <svg viewBox="0 0 64 80" role="img" aria-label={label} className="h-20 w-16 shrink-0">
      <g transform={`rotate(${f.turn} 32 32)${f.mirror ? ' translate(64 0) scale(-1 1)' : ''}`}>
        <polygon points={sides ? polygon(sides) : SHAPES[f.shape as 'arrow' | 'flag']} fill={f.solid ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      </g>
      {Array.from({ length: f.dots }, (_, i) => <circle key={i} cx={32 + (i - (f.dots - 1) / 2) * 9} cy="73" r="3" fill="currentColor" />)}
    </svg>
  );
}

const isFigure = (q: Question) => q.id.startsWith('tiu-figural');

function Prompt({ q, t }: { q: Question; t: T }) {
  return (
    <div lang="id" className="space-y-3">
      <p className="whitespace-pre-line break-words font-medium leading-relaxed">{q.text}</p>
      {q.figures && <div className="flex flex-wrap items-center gap-1" aria-label={t.figures} role="group">{q.figures.map((f, i) => <Figure key={i} code={f} t={t} />)}</div>}
    </div>
  );
}

function Explanation({ q, t }: { q: Question; t: T }) {
  return (
    <div className="space-y-1 text-sm">
      <p lang="id"><strong>{t.explain}:</strong> {q.explain}</p>
      {q.source && <p className="text-xs"><strong>{t.source}:</strong> <span lang="id">{q.source}</span></p>}
      {q.section === 'tkp' && <p className="text-xs">{t.tkpNote}</p>}
    </div>
  );
}

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export default function CpnsSkd({ lang = 'en' }: { lang?: Lang }) {
  const t: T = TR[lang === 'id' ? 'id' : 'en'];
  const [test, setTest] = useState<Saved | null>(null);
  const [track, setTrack] = useState<TrackId>('umum');
  const [blind, setBlind] = useState(false);
  const [now, setNow] = useState(0);
  const [ask, setAsk] = useState<'finish' | 'quit' | null>(null);
  const [late, setLate] = useState(false);
  const [filter, setFilter] = useState<'missed' | 'all' | Section>('missed');
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const s = readSaved(localStorage.getItem(STORE));
      if (s) { setTest(s); setTrack(s.track); setBlind(s.blind); }
    } catch { /* private mode */ }
    setNow(Date.now());
  }, []);

  const save = (s: Saved | null) => {
    setTest(s);
    try { if (s) localStorage.setItem(STORE, JSON.stringify(s)); else localStorage.removeItem(STORE); } catch { /* private mode */ }
  };

  const seed = test?.seed;
  const section = test?.section;
  const exam = useMemo(() => (seed === undefined ? [] : buildExam(seed, section)), [seed, section]);
  const running = !!test && !test.done && test.deadline !== null;
  const left = running && now ? secondsLeft(test.deadline!, now) : null;

  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [running]);

  const scrollUp = () => window.setTimeout(() => top.current?.scrollIntoView({ block: 'start' }), 0);

  useEffect(() => {
    if (left !== 0 || !test) return;
    save({ ...test, done: true });
    setLate(true); setAsk(null); scrollUp();
  }, [left, test]);

  const start = (s?: Section) => {
    const at = Date.now();
    const size = s ? PRACTICE_COUNT : SKD.count.twk + SKD.count.tiu + SKD.count.tkp;
    setNow(at); setLate(false); setAsk(null); setFilter(s ? 'all' : 'missed');
    save({ v: BANK_VERSION, seed: newSeed(), section: s, track, blind, deadline: s ? null : at + minutesFor(track, blind) * 60_000, answers: Array(size).fill(null), flags: [], at: 0, done: false });
    scrollUp();
  };

  const trackPicker = (onPick: (v: TrackId) => void) => (
    <label className="block max-w-sm text-sm font-bold">{t.track}
      <select value={track} onChange={e => onPick(e.target.value as TrackId)} className="mt-1 w-full border-2 border-border bg-background px-3 py-2 font-normal">
        {(Object.keys(TRACKS) as TrackId[]).map(k => <option key={k} value={k}>{t.tracks[k]}</option>)}
      </select>
    </label>
  );
  const h2 = 'text-sm font-black uppercase tracking-wide';

  if (!test) {
    const rule = TRACKS[track];
    return (
      <div className="scroll-mt-24 space-y-6" ref={top}>
        <p>{t.intro}</p>
        <p className="border-2 border-border bg-muted p-3 text-sm">{t.disclaimer}{t.idOnly && ` ${t.idOnly}`}</p>
        <section className="space-y-3">
          {trackPicker(setTrack)}
          {track === 'disabilitas' && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={blind} onChange={e => setBlind(e.target.checked)} />{t.blind}</label>}
          <p className="text-sm" data-testid="needs"><strong>{t.need}:</strong> {[rule.total != null && `${t.total} ${t.atLeast(rule.total)}`, ...SECTIONS.map(s => rule.min[s] != null && `${t.names[s]} ${t.atLeast(rule.min[s]!)}`)].filter(Boolean).join(', ')}</p>
        </section>
        <section className="space-y-3 border-2 border-border p-4 shadow-brutal">
          <h2 className={h2}>{t.full}</h2>
          <p className="text-sm">{t.fullHint(minutesFor(track, blind))}</p>
          <ul className="text-sm">{SECTIONS.map(s => <li key={s}><strong>{t.names[s]}</strong> ({t.long[s]}): {SKD.count[s]}</li>)}</ul>
          <Button onClick={() => start()}><Play size={16} aria-hidden="true" />{t.startFull}</Button>
        </section>
        <section className="space-y-3 border-2 border-border p-4">
          <h2 className={h2}>{t.practice}</h2>
          <p className="text-sm">{t.practiceHint}</p>
          <div className="flex flex-wrap gap-3">{SECTIONS.map(s => <Button key={s} variant="secondary" onClick={() => start(s)}>{t.startPractice(t.names[s])}</Button>)}</div>
        </section>
        <section className="space-y-1 text-sm">
          <h2 className={h2}>{t.rules}</h2>
          <p>{t.rulesText} <a className="underline" href={DECREE_URL} target="_blank" rel="noopener noreferrer">{t.rulesLink}</a></p>
          <p>{t.tkpNote}</p>
        </section>
      </div>
    );
  }

  const practice = !!test.section;
  const option = (q: Question, i: number) => (isFigure(q) ? <Figure code={q.options[i]} t={t} /> : <span lang="id" className="min-w-0 break-words">{q.options[i]}</span>);

  if (test.done) {
    const res = scoreExam(exam, test.answers);
    const verdict = judge(res.score, track);
    const shown = exam.map((q, i) => ({ q, i })).filter(({ q, i }) => (filter === 'all' ? true : filter === 'missed' ? pointsFor(q, test.answers[i]) < 5 : q.section === filter));
    return (
      <div className="scroll-mt-24 space-y-6" ref={top}>
        {late && <div role="status" className="border-2 border-border bg-muted p-3 text-sm font-bold">{t.timeUp}</div>}
        <section className="space-y-4">
          <h2 className="text-xl font-black">{t.result}</h2>
          {practice ? (
            <p className="border-2 border-border bg-lime-300 p-4 text-2xl font-black text-black shadow-brutal" data-testid="practice-score">{t.names[test.section!]}: {t.practiceScore(res.total, exam.length * 5)}</p>
          ) : (
            <>
              <div data-testid="verdict" className={`border-2 border-border p-4 text-black shadow-brutal ${verdict.pass ? 'bg-lime-300' : 'bg-amber-200'}`}>
                <p className="text-3xl font-black" data-testid="total">{res.total} <span className="text-base">{t.max} {SKD.maxTotal}</span></p>
                <p className="font-bold">{verdict.pass ? t.pass : t.fail} {t.verdictFor(t.tracks[track])}</p>
              </div>
              {trackPicker(v => { setTrack(v); save({ ...test, track: v }); })}
              <table className="w-full border-2 border-border text-left text-sm">
                <thead className="bg-muted"><tr>{[t.section, t.score, t.min, t.done].map(h => <th key={h} className="px-2 py-2">{h}</th>)}</tr></thead>
                <tbody>
                  {(['total', ...SECTIONS] as const).map(p => {
                    const c = verdict.checks.find(x => x.part === p);
                    return (
                      <tr key={p} className="border-t-2 border-border" data-testid={`row-${p}`}>
                        <th className="px-2 py-2">{p === 'total' ? t.total : t.names[p]}</th>
                        <td className="px-2 py-2">{p === 'total' ? `${res.total} / ${SKD.maxTotal}` : `${res.score[p]} / ${SKD.max[p]}`}</td>
                        <td className="px-2 py-2">{c ? `${c.min} ${c.ok ? '✓' : '✗'}` : '–'}</td>
                        <td className="px-2 py-2">{p === 'total' ? test.answers.filter(a => a !== null).length : res.answered[p]}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="text-sm">{t.passNote}</p>
            </>
          )}
          <Button onClick={() => { save(null); setLate(false); setAsk(null); scrollUp(); }}><RotateCcw size={16} aria-hidden="true" />{t.again}</Button>
          <p className="text-xs">{t.disclaimer}</p>
        </section>
        <section className="space-y-3">
          <h2 className={h2}>{t.review}</h2>
          <label className="block max-w-xs text-sm font-bold">{t.filter}
            <select value={filter} onChange={e => setFilter(e.target.value as typeof filter)} className="mt-1 w-full border-2 border-border bg-background px-3 py-2 font-normal">
              {(Object.keys(t.filters) as (typeof filter)[]).filter(f => !practice || f === 'missed' || f === 'all').map(f => <option key={f} value={f}>{t.filters[f]}</option>)}
            </select>
          </label>
          {!shown.length && <p className="text-sm">{t.none}</p>}
          <ol className="space-y-4" data-testid="review">
            {shown.map(({ q, i }) => {
              const a = test.answers[i];
              const best = q.scores.indexOf(5);
              return (
                <li key={q.id} className="space-y-3 border-2 border-border p-3">
                  <p className="text-xs font-bold">{i + 1}. {t.names[q.section]} · <span lang="id">{q.topic}</span> · {t.points(pointsFor(q, a))}</p>
                  <Prompt q={q} t={t} />
                  <dl className="space-y-1 text-sm">
                    <div className="flex flex-wrap items-center gap-2"><dt className="font-bold">{t.yours}:</dt><dd className="flex min-w-0 items-center gap-2">{a === null ? t.blank : <>{LETTERS[a]}. {option(q, a)}</>}</dd></div>
                    {a !== best && <div className="flex flex-wrap items-center gap-2"><dt className="font-bold">{q.section === 'tkp' ? t.best : t.right}:</dt><dd className="flex min-w-0 items-center gap-2">{LETTERS[best]}. {option(q, best)}</dd></div>}
                  </dl>
                  <Explanation q={q} t={t} />
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    );
  }

  const q = exam[test.at];
  const chosen = test.answers[test.at];
  const locked = practice && chosen !== null;
  const answeredCount = test.answers.filter(a => a !== null).length;
  const go = (at: number) => { save({ ...test, at }); setAsk(null); };
  const choose = (i: number) => { if (!locked) save({ ...test, answers: test.answers.map((a, k) => (k === test.at ? i : a)) }); };
  const flagged = test.flags.includes(test.at);

  return (
    <div className="scroll-mt-24 space-y-5" ref={top}>
      <div className="sticky top-[68px] z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-2 border-border bg-background px-3 py-2 text-sm">
        <strong>{t.names[q.section]} · {t.question(test.at + 1, exam.length)}</strong>
        <span data-testid="answered">{t.answered(answeredCount, exam.length)}</span>
        {left !== null && <span className={`font-bold ${left <= 300 ? 'bg-amber-200 px-1 text-black' : ''}`}>{t.left}: <span role="timer" className="tabular-nums" data-testid="timer">{clock(left)}</span></span>}
      </div>

      <section className="space-y-4" data-testid="question">
        <p className="text-xs font-bold uppercase" lang="id">{q.topic}</p>
        <Prompt q={q} t={t} />
        <div className={isFigure(q) ? 'grid grid-cols-2 gap-3 sm:grid-cols-5' : 'space-y-2'}>
          {q.options.map((_, i) => {
            const mark = locked && q.scores[i] === 5 ? 'bg-lime-300 text-black' : locked && chosen === i ? 'bg-amber-200 text-black' : chosen === i ? (isFigure(q) ? 'bg-muted outline outline-4 outline-accent' : 'bg-accent text-accent-foreground') : 'bg-background';
            return (
              <button key={`${q.id}-${i}`} type="button" aria-pressed={chosen === i} aria-disabled={locked} data-testid={`option-${i}`} onClick={() => choose(i)}
                className={`flex w-full items-start gap-3 border-2 border-border p-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${mark}`}>
                <span className="font-black">{LETTERS[i]}.</span>{option(q, i)}
                {locked && q.section === 'tkp' && <span className="ml-auto shrink-0 font-bold">{q.scores[i]}</span>}
              </button>
            );
          })}
        </div>
        {locked && (
          <div role="status" data-testid="feedback" className="space-y-2 border-2 border-border bg-muted p-3">
            <p className="font-bold">{q.section === 'tkp' ? t.tkpNow(pointsFor(q, chosen)) : pointsFor(q, chosen) ? t.correctNow : `${t.wrongNow} ${t.right}: ${LETTERS[q.scores.indexOf(5)]}.`}</p>
            <Explanation q={q} t={t} />
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" disabled={test.at === 0} onClick={() => go(test.at - 1)}><ArrowLeft size={16} aria-hidden="true" />{t.prev}</Button>
          <Button disabled={test.at === exam.length - 1} onClick={() => go(test.at + 1)}>{t.next}<ArrowRight size={16} aria-hidden="true" /></Button>
          {!practice && <Button variant="secondary" aria-pressed={flagged} onClick={() => save({ ...test, flags: flagged ? test.flags.filter(f => f !== test.at) : [...test.flags, test.at] })}><Flag size={16} aria-hidden="true" />{flagged ? t.unflag : t.flag}</Button>}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>{t.nav}</h2>
        <nav aria-label={t.nav} className="space-y-3">
          {SECTIONS.filter(s => exam.some(x => x.section === s)).map(s => (
            <div key={s}>
              <h3 className="mb-1 text-xs font-bold">{t.names[s]}</h3>
              <div className="flex flex-wrap gap-1">
                {exam.map((x, i) => {
                  if (x.section !== s) return null;
                  const a = test.answers[i];
                  const flag = test.flags.includes(i);
                  const full = pointsFor(x, a) === 5;
                  const state = practice && a !== null ? (full ? t.stateRight : t.stateLess) : [a !== null ? t.stateAnswered : t.stateBlank, flag && t.stateFlagged].filter(Boolean).join(', ');
                  const tone = flag || (practice && a !== null && !full) ? 'bg-amber-200 text-black' : a !== null ? 'bg-lime-300 text-black' : 'bg-background';
                  return (
                    <button key={x.id} type="button" onClick={() => go(i)} aria-current={i === test.at ? 'true' : undefined} aria-label={`${i + 1}, ${state}`}
                      className={`h-9 w-9 border-2 border-border text-xs font-bold tabular-nums ${tone} ${i === test.at ? 'outline outline-2 outline-offset-1 outline-accent' : ''}`}>{i + 1}</button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        {!practice && <p className="flex flex-wrap gap-4 text-xs">{['bg-lime-300', 'bg-amber-200', 'bg-background'].map((c, i) => <span key={c} className="inline-flex items-center gap-1"><span aria-hidden="true" className={`inline-block h-3 w-3 border-2 border-border ${c}`} />{t.legend[i]}</span>)}</p>}
      </section>

      {ask ? (
        <div role="alertdialog" aria-label={ask === 'finish' ? t.finish : t.quit} className="space-y-3 border-2 border-border bg-muted p-4 shadow-brutal">
          <p className="text-sm font-bold">{ask === 'finish' ? t.confirm(exam.length - answeredCount, test.flags.length) : t.quitAsk}</p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => { save(ask === 'finish' ? { ...test, done: true } : null); setAsk(null); scrollUp(); }}>{ask === 'finish' ? t.yes : t.quitYes}</Button>
            <Button variant="secondary" autoFocus onClick={() => setAsk(null)}>{t.no}</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => { if (practice && answeredCount === exam.length) { save({ ...test, done: true }); scrollUp(); } else setAsk('finish'); }}>{practice ? t.finishPractice : t.finish}</Button>
          <Button variant="ghost" onClick={() => setAsk('quit')}>{t.quit}</Button>
        </div>
      )}
      <p className="text-xs">{t.disclaimer}</p>
    </div>
  );
}
