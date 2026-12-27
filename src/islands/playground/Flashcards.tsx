import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowLeftRight, Download, FileUp, Play, Plus, Shuffle, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { LoadFileButton } from '@/components/ui/LoadFileButton';
import { downloadService } from '@/services/download';
import { loadJson } from '@/tools/documents/doc-common.lib';
import {
  GRADES, NEW_PER_SESSION, backupJson, cleanDecks, countDue, dayNumber, deckCsv, grade, newCard, nextIntervals, parseCards, readBackup, shuffle, studyQueue, uid,
  type Card, type Deck, type Grade,
} from '@/tools/playground/flashcards.lib';
import { AreaField, Section, TextField, fieldBox, fmt, iconButton } from '@/islands/documents/DocFields';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Make a deck, then study a little every day. Cards you know come back later, cards you forget come back soon. Everything is saved in this browser.',
  decks: 'Your decks', newDeck: 'New deck name', create: 'Create deck', noDecks: 'No decks yet. Create one or load a backup.', cards: '{n} cards', due: '{n} to review', fresh: '{n} new', open: 'Open {d}', back: 'All decks',
  study: 'Study now', studyNone: 'Nothing is due today', practice: 'Practise all cards', add: 'Add card', front: 'Front', backSide: 'Back', frontPh: 'Question or word', backPh: 'Answer or meaning', list: 'Cards', empty: 'Add your first card above, or paste a list.', deleteCard: 'Delete card {n}', cardFront: 'Front of card {n}', cardBack: 'Back of card {n}', more: 'Show more',
  import: 'Paste or import a list', importBox: 'Cards', importHint: 'One card per line: front, then a tab, comma, semicolon or “=”, then back. You can paste two columns from a spreadsheet.', importBtn: 'Add {n} cards', loadCsv: 'Load CSV file',
  rename: 'Deck name', deleteDeck: 'Delete deck', confirmDeck: 'Delete “{d}” and its {n} cards?', csv: 'Export CSV', backup: 'Back up all decks', restore: 'Load a backup', restored: '{n} decks added.', badBackup: 'That file is not a flashcard backup.', full: 'The browser’s storage is full, so changes are no longer saved. Back up your decks and delete some.',
  progress: '{i} of {n}', flip: 'Show answer', flipHint: 'Tap the card or press Space', again: 'Forgot', hard: 'Hard', good: 'Good', easy: 'Easy', today: 'today', days: '{n} d', keys: 'Keys: Space to flip, 1–4 to answer.', done: 'Finished!', doneText: 'You studied {n} cards.', backTo: 'Back to {d}', reverse: 'Show the back first', stop: 'Stop', question: 'Question', answer: 'Answer',
  practiceNote: 'Practice doesn’t change when cards come back.', sample: 'Try a sample deck', sampleName: 'Capital cities',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Buat satu dek, lalu belajar sedikit setiap hari. Kartu yang Anda hafal muncul lagi lebih lama, kartu yang lupa muncul lagi lebih cepat. Semuanya tersimpan di browser ini.',
    decks: 'Dek Anda', newDeck: 'Nama dek baru', create: 'Buat dek', noDecks: 'Belum ada dek. Buat baru atau muat cadangan.', cards: '{n} kartu', due: '{n} perlu diulang', fresh: '{n} baru', open: 'Buka {d}', back: 'Semua dek',
    study: 'Belajar sekarang', studyNone: 'Tidak ada yang perlu diulang hari ini', practice: 'Latihan semua kartu', add: 'Tambah kartu', front: 'Depan', backSide: 'Belakang', frontPh: 'Pertanyaan atau kata', backPh: 'Jawaban atau arti', list: 'Kartu', empty: 'Tambahkan kartu pertama di atas, atau tempel daftar.', deleteCard: 'Hapus kartu {n}', cardFront: 'Depan kartu {n}', cardBack: 'Belakang kartu {n}', more: 'Tampilkan lagi',
    import: 'Tempel atau impor daftar', importBox: 'Kartu', importHint: 'Satu kartu per baris: depan, lalu tab, koma, titik koma, atau “=”, lalu belakang. Bisa juga menempel dua kolom dari spreadsheet.', importBtn: 'Tambahkan {n} kartu', loadCsv: 'Muat file CSV',
    rename: 'Nama dek', deleteDeck: 'Hapus dek', confirmDeck: 'Hapus “{d}” beserta {n} kartunya?', csv: 'Ekspor CSV', backup: 'Cadangkan semua dek', restore: 'Muat cadangan', restored: '{n} dek ditambahkan.', badBackup: 'Berkas itu bukan cadangan kartu belajar.', full: 'Penyimpanan browser penuh, jadi perubahan tidak tersimpan lagi. Cadangkan dek Anda lalu hapus sebagian.',
    progress: '{i} dari {n}', flip: 'Lihat jawaban', flipHint: 'Ketuk kartu atau tekan Spasi', again: 'Lupa', hard: 'Sulit', good: 'Ingat', easy: 'Mudah', today: 'hari ini', days: '{n} hr', keys: 'Tombol: Spasi untuk membalik, 1–4 untuk menjawab.', done: 'Selesai!', doneText: 'Anda mempelajari {n} kartu.', backTo: 'Kembali ke {d}', reverse: 'Tampilkan sisi belakang dulu', stop: 'Berhenti', question: 'Pertanyaan', answer: 'Jawaban',
    practiceNote: 'Latihan tidak mengubah jadwal munculnya kartu.', sample: 'Coba dek contoh', sampleName: 'Ibu kota negara',
  },
};
const SAMPLE: Record<Lang, [string, string][]> = {
  en: [['Indonesia', 'Jakarta'], ['Japan', 'Tokyo'], ['Australia', 'Canberra'], ['Canada', 'Ottawa'], ['Egypt', 'Cairo'], ['Brazil', 'Brasília']],
  id: [['Jepang', 'Tokyo'], ['Australia', 'Canberra'], ['Kanada', 'Ottawa'], ['Mesir', 'Kairo'], ['Brasil', 'Brasília'], ['Turki', 'Ankara']],
};

const STORE = 'gwt:flashcards:v1';
const PAGE = 100;
const TONE: Record<Grade, string> = { again: 'bg-red-400', hard: 'bg-amber-300', good: 'bg-green-400', easy: 'bg-sky-300' };
interface Session { queue: Card[]; total: number; seen: number; practice: boolean; flipped: boolean }

export default function Flashcards({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [decks, setDecks] = useState<Deck[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [paste, setPaste] = useState('');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [full, setFull] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [reverse, setReverse] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [today, setToday] = useState(0);
  const frontRef = useRef<HTMLTextAreaElement>(null), cardRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setDecks(cleanDecks(loadJson<{ decks?: unknown }>(STORE)?.decks) ?? []);
    setToday(dayNumber(Date.now())); setLoaded(true);
    // The page may stay open past midnight.
    const tick = () => setToday(dayNumber(Date.now()));
    document.addEventListener('visibilitychange', tick);
    return () => document.removeEventListener('visibilitychange', tick);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(STORE, JSON.stringify({ decks })); setFull(false); } catch { setFull(true); }
  }, [decks, loaded]);

  const deck = decks.find(d => d.id === openId) ?? null;
  const patch = useCallback((id: string, f: (d: Deck) => Deck) => setDecks(all => all.map(d => (d.id === id ? f(d) : d))), []);
  const addDeck = (n: string, cards: Card[] = []) => { const d: Deck = { id: uid(), name: n.trim().slice(0, 200) || t.decks, cards }; setDecks(all => [...all, d]); setOpenId(d.id); setName(''); setNote(null); setLimit(PAGE); };
  const parsed = useMemo(() => parseCards(paste), [paste]);
  const addCard = () => {
    if (!deck || !front.trim() || !back.trim()) return;
    patch(deck.id, d => ({ ...d, cards: [...d.cards, newCard(front.trim(), back.trim())] }));
    setFront(''); setBack(''); frontRef.current?.focus();
  };

  const start = (practice: boolean) => {
    if (!deck) return;
    const queue = practice ? shuffle(deck.cards) : studyQueue(deck, today, NEW_PER_SESSION);
    if (queue.length) setSession({ queue, total: queue.length, seen: 0, practice, flipped: false });
  };
  const flip = useCallback(() => setSession(s => (s ? { ...s, flipped: !s.flipped } : s)), []);
  const answer = useCallback((g: Grade) => {
    if (!session?.flipped || !session.queue.length || !openId) return;
    const [c, ...rest] = session.queue;
    let queue = rest;
    if (!session.practice) {
      const next = grade(c, g, today);
      patch(openId, d => ({ ...d, cards: d.cards.map(x => (x.id === c.id ? { ...next, front: x.front, back: x.back } : x)) }));
      if (g === 'again') queue = [...rest.slice(0, 4), next, ...rest.slice(4)];
    } else if (g === 'again') queue = [...rest, c];
    setSession({ ...session, queue, seen: session.seen + (g === 'again' ? 0 : 1), flipped: false });
  }, [session, openId, today, patch]);

  useEffect(() => {
    if (!session?.queue.length) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
      if (e.key === ' ') { e.preventDefault(); flip(); }
      else if (/^[1-4]$/.test(e.key)) { e.preventDefault(); answer(GRADES[Number(e.key) - 1]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, flip, answer]);
  const currentId = session?.queue[0]?.id;
  useEffect(() => { if (currentId) cardRef.current?.focus({ preventScroll: true }); }, [currentId]);

  const restore = (text: string) => {
    const got = readBackup(text);
    if (!got) { setNote({ ok: false, text: t.badBackup }); return; }
    // Loading the same backup twice must not give two decks one id.
    setDecks(all => [...all, ...got.map(d => (all.some(x => x.id === d.id) ? { ...d, id: uid() } : d))]);
    setNote({ ok: true, text: fmt(t.restored, { n: got.length }) });
  };
  const save = (text: string, filename: string, type: string) => void downloadService.download(new Blob([text], { type }), filename);
  const storage = full && <Alert variant="error">{t.full}</Alert>;

  // ---------------------------------------------------------------- studying
  if (session && deck) {
    const c = session.queue[0];
    if (!c) return (
      <div className="space-y-4 border-2 border-border p-6 text-center" data-testid="session-done">
        <p className="text-2xl font-black">{t.done}</p>
        <p>{fmt(t.doneText, { n: session.seen })}</p>
        <Button onClick={() => setSession(null)}>{fmt(t.backTo, { d: deck.name })}</Button>
      </div>
    );
    const q = reverse ? c.back : c.front, a = reverse ? c.front : c.back, wait = nextIntervals(c, today);
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={() => setSession(null)}><ArrowLeft className="h-4 w-4" />{t.stop}</Button>
          <span className="text-sm font-semibold tabular-nums" data-testid="progress">{fmt(t.progress, { i: Math.min(session.seen + 1, session.total), n: session.total })}</span>
        </div>
        <div className="h-2 border-2 border-border" aria-hidden="true"><div className="h-full bg-accent" style={{ width: `${(session.seen / session.total) * 100}%` }} /></div>
        <button ref={cardRef} type="button" onClick={flip} data-testid="study-card" aria-live="polite"
          className="flex min-h-[16rem] w-full flex-col items-center justify-center gap-4 border-2 border-border bg-muted p-6 shadow-brutal">
          <span className="sr-only">{t.question}: </span>
          <span className={`max-w-full whitespace-pre-wrap break-words font-bold ${q.length > 80 ? 'text-lg' : 'text-3xl'}`}>{q}</span>
          {session.flipped ? <>
            <span className="w-24 border-t-2 border-border" aria-hidden="true" /><span className="sr-only">{t.answer}: </span>
            <span className={`max-w-full whitespace-pre-wrap break-words ${a.length > 80 ? 'text-base' : 'text-2xl'}`} data-testid="answer">{a}</span>
          </> : <span className="text-xs text-muted-foreground">{t.flipHint}</span>}
        </button>
        {session.flipped ? (
          <div className="grid grid-cols-4 gap-2">
            {GRADES.map(g => (
              <button key={g} type="button" onClick={() => answer(g)} className={`min-h-14 border-2 border-border px-1 py-2 text-sm font-bold text-black shadow-brutal-sm ${TONE[g]}`}>
                {t[g]}{!session.practice && <span className="block text-xs font-normal">{wait[g] ? fmt(t.days, { n: wait[g] }) : t.today}</span>}
              </button>
            ))}
          </div>
        ) : <Button className="w-full" onClick={flip}>{t.flip}</Button>}
        <p className="text-center text-xs text-muted-foreground">{session.practice ? `${t.practiceNote} ` : ''}{t.keys}</p>
        {storage}
      </div>
    );
  }

  // ---------------------------------------------------------------- one deck
  if (deck) {
    const { due, fresh } = countDue(deck, today), ready = due + Math.min(fresh, NEW_PER_SESSION);
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={() => { setOpenId(null); setNote(null); }}><ArrowLeft className="h-4 w-4" />{t.back}</Button>
        {storage}
        <div className="flex flex-wrap items-end gap-3">
          <TextField className="flex-1 basis-60" label={t.rename} value={deck.name} onChange={v => patch(deck.id, d => ({ ...d, name: v.slice(0, 200) }))} />
          <p className="pb-2 text-sm" data-testid="deck-counts">{fmt(t.cards, { n: deck.cards.length })} · {fmt(t.due, { n: due })} · {fmt(t.fresh, { n: fresh })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => start(false)} disabled={!ready}><Play className="h-4 w-4" />{ready || !deck.cards.length ? t.study : t.studyNone}</Button>
          <Button variant="secondary" onClick={() => start(true)} disabled={!deck.cards.length}><Shuffle className="h-4 w-4" />{t.practice}</Button>
          <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" checked={reverse} onChange={e => setReverse(e.target.checked)} className="h-4 w-4 accent-accent" /><ArrowLeftRight className="h-4 w-4" />{t.reverse}</label>
        </div>
        <form className="grid gap-3 border-2 border-border p-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); addCard(); }}>
          {([['front', t.front, t.frontPh, front, setFront], ['back', t.backSide, t.backPh, back, setBack]] as const).map(([k, l, ph, v, on]) => (
            <label key={k} className="block space-y-1 text-sm"><span className="block font-semibold">{l}</span>
              <textarea ref={k === 'front' ? frontRef : undefined} rows={2} value={v} placeholder={ph} onChange={e => on(e.target.value)} className={fieldBox}
                onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); addCard(); } }} /></label>
          ))}
          <Button type="submit" disabled={!front.trim() || !back.trim()} className="sm:col-span-2 sm:justify-self-start"><Plus className="h-4 w-4" />{t.add}</Button>
        </form>
        <Section title={t.import} open={false}>
          <AreaField label={t.importBox} value={paste} onChange={setPaste} rows={5} hint={t.importHint} />
          <div className="flex flex-wrap gap-3">
            <Button disabled={!parsed.length} onClick={() => { patch(deck.id, d => ({ ...d, cards: [...d.cards, ...parsed.map(([f, b]) => newCard(f, b))] })); setPaste(''); }}><FileUp className="h-4 w-4" />{fmt(t.importBtn, { n: parsed.length })}</Button>
            <LoadFileButton label={t.loadCsv} accept=".csv,.tsv,.txt,text/csv" onLoad={v => setPaste(v)} />
          </div>
        </Section>
        <section className="space-y-2" aria-label={t.list}>
          <h2 className="text-sm font-bold uppercase tracking-wide">{t.list}</h2>
          {!deck.cards.length && <p className="text-sm text-muted-foreground">{t.empty}</p>}
          <ul className="space-y-2" data-testid="card-list">
            {deck.cards.slice(0, limit).map((c, i) => (
              <li key={c.id} className="flex items-start gap-2">
                {(['front', 'back'] as const).map(k => (
                  <textarea key={k} rows={Math.min(4, Math.max(1, c[k].split('\n').length))} value={c[k]} aria-label={fmt(k === 'front' ? t.cardFront : t.cardBack, { n: i + 1 })} className={`${fieldBox} flex-1 resize-y`}
                    onChange={e => patch(deck.id, d => ({ ...d, cards: d.cards.map(x => (x.id === c.id ? { ...x, [k]: e.target.value } : x)) }))} />
                ))}
                <button type="button" className={iconButton} aria-label={fmt(t.deleteCard, { n: i + 1 })} onClick={() => patch(deck.id, d => ({ ...d, cards: d.cards.filter(x => x.id !== c.id) }))}><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          {deck.cards.length > limit && <Button variant="secondary" onClick={() => setLimit(limit + PAGE)}>{t.more}</Button>}
        </section>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" disabled={!deck.cards.length} onClick={() => save(deckCsv(deck), `${deck.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'flashcards'}.csv`, 'text/csv;charset=utf-8')}><Download className="h-4 w-4" />{t.csv}</Button>
          <Button variant="ghost" onClick={() => { if (window.confirm(fmt(t.confirmDeck, { d: deck.name, n: deck.cards.length }))) { setDecks(all => all.filter(d => d.id !== deck.id)); setOpenId(null); } }}><Trash2 className="h-4 w-4" />{t.deleteDeck}</Button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- all decks
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {storage}
      <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); if (name.trim()) addDeck(name); }}>
        <TextField className="flex-1 basis-60" label={t.newDeck} value={name} onChange={setName} />
        <Button type="submit" disabled={!name.trim()}><Plus className="h-4 w-4" />{t.create}</Button>
      </form>
      <h2 className="text-sm font-bold uppercase tracking-wide">{t.decks}</h2>
      {loaded && !decks.length && <div className="space-y-3 border-2 border-dashed border-border p-4 text-sm"><p>{t.noDecks}</p><Button variant="secondary" onClick={() => addDeck(t.sampleName, SAMPLE[lang].map(([f, b]) => newCard(f, b)))}>{t.sample}</Button></div>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="deck-list">
        {decks.map(d => { const { due, fresh } = countDue(d, today); return (
          <li key={d.id}>
            <button type="button" onClick={() => { setOpenId(d.id); setNote(null); setLimit(PAGE); }} aria-label={fmt(t.open, { d: d.name })} className="w-full space-y-1 border-2 border-border bg-muted p-4 text-left shadow-brutal press-brutal">
              <span className="block break-words font-bold">{d.name}</span>
              <span className="block text-sm text-muted-foreground">{fmt(t.cards, { n: d.cards.length })} · {fmt(t.due, { n: due })} · {fmt(t.fresh, { n: fresh })}</span>
            </button>
          </li>
        ); })}
      </ul>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" disabled={!decks.length} onClick={() => save(backupJson(decks), 'flashcards-backup.json', 'application/json')}><Download className="h-4 w-4" />{t.backup}</Button>
        <LoadFileButton label={t.restore} accept=".json,application/json" onLoad={restore} />
      </div>
      {note && <Alert variant={note.ok ? 'success' : 'error'}>{note.text}</Alert>}
    </div>
  );
}
