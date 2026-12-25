import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Download, FileText, LocateFixed, Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { downloadService } from '@/services/download';
import { CITIES, fmtTime, type PrayerName } from '@/tools/calculators/prayer.lib';
import { cityNameOf, DEFAULT_PLACE, loadPlace, locatePlace, savePlace, zoneName, type Place } from '@/tools/calculators/prayer-place';
import {
  addDays, countdownParts, dueReminder, fastingState, imsakiyahCsv, imsakiyahPdf, imsakiyahRows, TABLE_COLUMNS, timesOn, zonedNow, type Settings,
} from '@/tools/calculators/imsakiyah.lib';
import { ramadanAt } from '@/tools/calculators/ramadan-dates.lib';
import { formatGregorian, WEEKDAYS } from '@/tools/calculators/hijri.lib';
import { localizePath, type Lang } from '@/i18n/config';

const TR = {
  en: {
    intro: (r: string) => `Imsak, Subuh and iftar (berbuka) times for Ramadan ${r} in any Indonesian city, with a live countdown. Times are worked out on your device with the Kemenag method; your location never leaves it.`,
    city: 'City', myLocation: 'Use my location', myPlace: 'My location', locating: 'Finding your location…', locDenied: 'Location access was blocked. Pick a city instead.',
    names: { imsak: 'Imsak', subuh: 'Subuh (Fajr)', terbit: 'Sunrise', dhuha: 'Dhuha', dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib (Iftar)', isya: 'Isya' } as Record<PrayerName, string>,
    short: { imsak: 'Imsak', subuh: 'Subuh', terbit: 'Sunrise', dhuha: 'Dhuha', dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib', isya: 'Isya' } as Record<PrayerName, string>,
    inText: { imsak: 'Imsak in', subuh: 'Subuh in', maghrib: 'Iftar in' }, at: (time: string, zone: string) => `at ${time} ${zone}`,
    before: 'Ramadan starts in', beforeSub: (d: string, time: string, zone: string) => `First Imsak: ${d}, ${time} ${zone}`, days: (n: number) => (n === 1 ? '1 day' : `${n} days`),
    day: (n: number, of: number) => `Fasting day ${n} of ${of}`, tomorrow: (n: number, of: number) => `Up next: fasting day ${n} of ${of}`, now: (p: string) => `It is time to break the fast in ${p}.`,
    after: (y: number) => `Ramadan ${y} H is over. Eid mubarak!`, today: 'Today in', loading: 'Loading the clock…',
    remind: 'Play a sound at Imsak and iftar', remindHint: 'Works only while this page is open. Your phone may pause it when the screen is off, so do not rely on it alone.', imsakNow: 'It is Imsak.',
    table: 'Ramadan timetable', start: 'First day of fasting', length: 'Length', lengthOpt: (n: number, eid: string) => `${n} days (Idulfitri ${eid})`, ihtiyat: 'Kemenag safety margin (ihtiyat, 2 min)',
    official: 'Kemenag’s calendar and Muhammadiyah both start on 8 February 2027. Muhammadiyah fasts 29 days (Idulfitri 9 March); the Kemenag calendar has 30 days (Idulfitri 10 March). The government decides officially at the sidang isbat, so change the start or length here if it differs.',
    expected: (d: string, eid: string) => `Expected dates: fasting starts on ${d} and Idulfitri is on ${eid}. They are calculated with the moon criterion Kemenag uses (3° high, 6.4° from the sun). Muhammadiyah uses another calendar and can differ by a day. The government decides officially at the sidang isbat, so change the start or length here if it differs.`,
    print: 'Print', pdf: 'Download PDF', csv: 'Download CSV', no: 'Day', date: 'Date', allCols: 'Show all prayer times', pdfFail: 'The PDF could not be made. Try again, or use Print.',
    title: (r: string) => `Ramadan imsakiyah ${r}`, method: 'Unofficial calculation with the Kemenag method (Subuh 20°, Isya 18°, Imsak 10 minutes before Subuh). It can differ by a minute or two from the schedule of your local Kemenag office or mosque; follow those.',
    prayers: 'Intention and iftar prayer', niat: 'Intention to fast (at night, before Subuh)', doa: 'Prayer after breaking the fast', src: 'Source: NU Online', wording: 'Other wordings exist; follow what you were taught.',
    niatMean: 'I intend to fast tomorrow to fulfil the obligation of the month of Ramadan this year, for Allah the Exalted.',
    doaMean: 'The thirst is gone, the veins are moistened, and the reward is certain, God willing. (Abu Dawud)',
    more: 'Prayer times for the rest of the year and the Qibla:', moreLink: 'Jadwal Sholat',
  },
  id: {
    intro: (r: string) => `Waktu imsak, subuh, dan buka puasa Ramadan ${r} untuk kota mana pun di Indonesia, lengkap dengan hitung mundur. Dihitung di perangkat Anda dengan metode Kemenag; lokasi Anda tidak pernah keluar dari perangkat.`,
    city: 'Kota', myLocation: 'Pakai lokasi saya', myPlace: 'Lokasi saya', locating: 'Mencari lokasi Anda…', locDenied: 'Akses lokasi diblokir. Pilih kota saja.',
    names: { imsak: 'Imsak', subuh: 'Subuh', terbit: 'Terbit', dhuha: 'Dhuha', dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib (Berbuka)', isya: 'Isya' } as Record<PrayerName, string>,
    short: { imsak: 'Imsak', subuh: 'Subuh', terbit: 'Terbit', dhuha: 'Dhuha', dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib', isya: 'Isya' } as Record<PrayerName, string>,
    inText: { imsak: 'Imsak dalam', subuh: 'Subuh dalam', maghrib: 'Berbuka dalam' }, at: (time: string, zone: string) => `pukul ${time} ${zone}`,
    before: 'Ramadan mulai dalam', beforeSub: (d: string, time: string, zone: string) => `Imsak pertama: ${d}, ${time} ${zone}`, days: (n: number) => `${n} hari`,
    day: (n: number, of: number) => `Puasa hari ke-${n} dari ${of}`, tomorrow: (n: number, of: number) => `Berikutnya: puasa hari ke-${n} dari ${of}`, now: (p: string) => `Sudah waktunya berbuka puasa di ${p}.`,
    after: (y: number) => `Ramadan ${y} H telah selesai. Selamat Idulfitri!`, today: 'Hari ini di', loading: 'Memuat jam…',
    remind: 'Bunyikan suara saat Imsak dan berbuka', remindHint: 'Hanya bekerja selama halaman ini terbuka. Ponsel bisa menghentikannya saat layar mati, jadi jangan hanya mengandalkan ini.', imsakNow: 'Sudah Imsak.',
    table: 'Jadwal imsakiyah', start: 'Hari pertama puasa', length: 'Lama puasa', lengthOpt: (n: number, eid: string) => `${n} hari (Idulfitri ${eid})`, ihtiyat: 'Ihtiyat Kemenag (2 menit)',
    official: 'Kalender Kemenag dan Muhammadiyah sama-sama memulai puasa pada 8 Februari 2027. Muhammadiyah berpuasa 29 hari (Idulfitri 9 Maret); kalender Kemenag 30 hari (Idulfitri 10 Maret). Pemerintah menetapkannya secara resmi lewat sidang isbat, jadi ubah awal atau lama puasa di sini kalau hasilnya berbeda.',
    expected: (d: string, eid: string) => `Tanggal perkiraan: puasa mulai ${d} dan Idulfitri ${eid}. Dihitung dengan kriteria hilal yang dipakai Kemenag (tinggi 3°, elongasi 6,4°). Muhammadiyah memakai kalender lain dan bisa berbeda satu hari. Pemerintah menetapkannya secara resmi lewat sidang isbat, jadi ubah awal atau lama puasa di sini kalau hasilnya berbeda.`,
    print: 'Cetak', pdf: 'Unduh PDF', csv: 'Unduh CSV', no: 'Hari', date: 'Tanggal', allCols: 'Tampilkan semua waktu sholat', pdfFail: 'PDF gagal dibuat. Coba lagi, atau pakai Cetak.',
    title: (r: string) => `Jadwal Imsakiyah Ramadan ${r}`, method: 'Perhitungan tidak resmi dengan metode Kemenag (Subuh 20°, Isya 18°, Imsak 10 menit sebelum Subuh). Bisa berbeda satu-dua menit dari jadwal kantor Kemenag atau masjid setempat; ikuti jadwal setempat.',
    prayers: 'Niat puasa dan doa berbuka', niat: 'Niat puasa Ramadan (malam hari, sebelum Subuh)', doa: 'Doa setelah berbuka', src: 'Sumber: NU Online', wording: 'Ada redaksi lain; ikuti yang diajarkan kepada Anda.',
    niatMean: 'Aku berniat puasa esok hari demi menunaikan kewajiban bulan Ramadan tahun ini karena Allah ta’ala.',
    doaMean: 'Telah hilang rasa haus, urat-urat telah basah, dan pahala menjadi tetap, insyaallah. (HR Abu Dawud)',
    more: 'Waktu sholat sepanjang tahun dan arah kiblat:', moreLink: 'Jadwal Sholat',
  },
};

// Texts as printed by NU Online (see the links); shown with their source.
const NIAT = { ar: 'نَوَيْتُ صَوْمَ غَدٍ عَنْ أَدَاءِ فَرْضِ شَهْرِ رَمَضَانَ هذِهِ السَّنَةِ لِلهِ تَعَالَى', latin: 'Nawaitu shauma ghadin ‘an adā’i fardhi syahri Ramadhāna hādzihis sanati lillāhi ta‘ālā', url: 'https://islam.nu.or.id/ramadhan/ini-lafal-niat-puasa-ramadhan-kBG5x' };
const DOA = { ar: 'ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ، وَثَبَتَ الأَجْرُ إِنْ شَاءَ الله', latin: 'Dzahabadh dhamâ’u wabtalatil-‘urûqu wa tsabatal-ajru insyâ-allâh', url: 'https://islam.nu.or.id/syariah/doa-dan-amalan-sunnah-buka-puasa-fd91U' };

const STORE = 'gwt:imsakiyah';
const BUILT = Number(import.meta.env.PUBLIC_BUILD_TIME) || Date.now();
interface Dates { start: string; length: 29 | 30 }

/** Three soft notes. The audio context is created by the click that turns the reminder on, as browsers require. */
function chime(ctx: AudioContext) {
  void ctx.resume();
  [523.25, 659.25, 783.99].forEach((f, i) => {
    const at = ctx.currentTime + i * 0.45, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.3, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at); osc.stop(at + 0.95);
  });
}

const formatIso = (iso: string, L: 'en' | 'id') => { const [year, month, day] = iso.split('-').map(Number); return formatGregorian({ year, month, day }, L); };

export default function ImsakiyahRamadan({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en';
  const t = TR[L];
  const uid = useId();
  const [now, setNow] = useState<number | null>(null); // null until mounted: the server has no clock
  const [place, setPlace] = useState<Place>(DEFAULT_PLACE);
  const [ihtiyat, setIhtiyat] = useState(true);
  const [chosen, setChosen] = useState<Dates | null>(null);
  const [remind, setRemind] = useState(false);
  const [rang, setRang] = useState<'imsak' | 'maghrib' | null>(null);
  const [locMsg, setLocMsg] = useState('');
  const [allCols, setAllCols] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const prev = useRef<number | null>(null);

  useEffect(() => {
    const s = loadPlace();
    if (s.place) setPlace(s.place);
    if (typeof s.ihtiyat === 'boolean') setIhtiyat(s.ihtiyat);
    try {
      const o = JSON.parse(localStorage.getItem(STORE) || '{}');
      if (typeof o.start === 'string' && (o.length === 29 || o.length === 30)) setChosen({ start: o.start, length: o.length });
    } catch { /* private mode */ }
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearInterval(id); void audio.current?.close(); };
  }, []);

  const changePlace = (p: Place, margin = ihtiyat) => { setPlace(p); setIhtiyat(margin); savePlace({ place: p, ihtiyat: margin }); };

  // Moves to the next Ramadan by itself. A choice of dates belongs to its own year only.
  const ramadan = ramadanAt(now ?? BUILT);
  const { start, length } = chosen && ramadan.options.includes(chosen.start) ? chosen : ramadan;
  const yearText = `${ramadan.year} H / ${ramadan.label}`;
  const official = ramadan.published ? t.official : t.expected(formatIso(ramadan.start, L), formatIso(addDays(ramadan.start, ramadan.length), L));
  const changeDates = (s: string, l: 29 | 30) => { setChosen({ start: s, length: l }); try { localStorage.setItem(STORE, JSON.stringify({ start: s, length: l })); } catch { /* private mode */ } };

  const s: Settings = useMemo(() => ({ start, length, place, ihtiyat: ihtiyat ? 2 : 0 }), [start, length, place, ihtiyat]);
  const rows = useMemo(() => imsakiyahRows(s), [s]);
  const zone = zoneName(place.tz);
  const today = now === null ? null : zonedNow(now, place.tz);
  const todayIso = today?.iso ?? null;
  const times = useMemo(() => (todayIso ? timesOn(todayIso, s) : null), [todayIso, s]);
  const state = now === null ? null : fastingState(s, now);
  const left = state?.target && now !== null ? countdownParts(state.target - now) : null;
  const justBroke = state?.phase !== 'before' && !!today && !!times && rows.some(r => r.iso === today.iso)
    && today.minutes >= Math.ceil(times.maghrib - 1e-6) && today.minutes < times.maghrib + 10;

  useEffect(() => {
    if (now === null) return;
    const due = remind && prev.current !== null ? dueReminder(s, prev.current, now) : null;
    prev.current = now;
    if (due) { setRang(due); if (audio.current) chime(audio.current); }
  }, [now, remind, s]);

  // The page title carries the year of the last build; correct it if that Ramadan has passed since.
  useEffect(() => { if (now !== null && ramadanAt(BUILT).year !== ramadan.year) document.title = t.title(yearText); }, [now === null, ramadan.year]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleRemind = (on: boolean) => {
    setRemind(on); setRang(null);
    if (!on) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      audio.current ??= new Ctx();
      chime(audio.current); // so you hear what it sounds like
    } catch { /* no audio on this device: the message still shows */ }
  };

  const fmtDate = (iso: string) => formatIso(iso, L);
  const shortDate = (iso: string) => { const [d, m] = fmtDate(iso).split(' '); return `${d} ${m.slice(0, 3)}`; };
  const weekday = (iso: string) => WEEKDAYS[L][new Date(`${iso}T00:00:00Z`).getUTCDay()];
  const file = `imsakiyah-ramadan-${ramadan.label.replace('–', '-')}-${place.name.toLowerCase().replace(/\W+/g, '-').replace(/-$/, '')}`;
  const subtitle = `${place.name} (${zone}) · ${fmtDate(start)} – ${fmtDate(addDays(start, length - 1))}`;
  const head = [t.no, t.date, ...TABLE_COLUMNS.map(c => t.short[c])];

  const savePdf = async () => {
    setPdfError(false);
    try {
      const bytes = await imsakiyahPdf(rows, { title: t.title(yearText), subtitle, head: head.map((h, i) => (i ? h : 'No')), notes: [t.method, official, 'goodwebtools.com'], dates: rows.map(r => `${WEEKDAYS[L][r.weekday]}, ${shortDate(r.iso)} ${r.iso.slice(0, 4)}`) });
      await downloadService.download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${file}.pdf`);
    } catch { setPdfError(true); }
  };
  const locate = () => {
    setLocMsg(t.locating);
    locatePlace(t.myPlace, p => { changePlace(p); setLocMsg(''); }, () => setLocMsg(t.locDenied));
  };

  // On a phone the table keeps the times that matter for fasting; the rest is one tap away.
  const colClass = (c: PrayerName) => (!allCols && (c === 'terbit' || c === 'dzuhur' || c === 'ashar') ? 'hidden sm:table-cell' : '');
  const select = 'w-full min-w-0 border-2 border-border bg-background px-2 py-2 text-sm';
  const h2 = 'text-sm font-black uppercase tracking-wide';
  const cityValue = cityNameOf(place);

  const prayer = (title: string, p: typeof NIAT, mean: string) => (
    <div className="space-y-1">
      <h3 className="font-bold">{title}</h3>
      <p lang="ar" dir="rtl" className="text-xl leading-loose">{p.ar}</p>
      <p className="italic">{p.latin}</p>
      <p>{mean}</p>
      <p className="text-xs"><a href={p.url} target="_blank" rel="noopener noreferrer" className="underline">{t.src}</a></p>
    </div>
  );

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro(yearText)}</p>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 space-y-1 text-sm sm:max-w-sm">
          <label htmlFor={`${uid}-c`} className="block font-semibold">{t.city}</label>
          <select id={`${uid}-c`} value={cityValue} onChange={e => { const c = CITIES.find(x => x.name === e.target.value); if (c) changePlace(c); }} className={select}>
            {!cityValue && <option value="">{place.name}</option>}
            {CITIES.map(c => <option key={c.name} value={c.name}>{c.name} — {c.province}</option>)}
          </select>
        </div>
        <Button variant="secondary" onClick={locate}><LocateFixed className="h-4 w-4" />{t.myLocation}</Button>
      </div>
      {locMsg && (locMsg === t.locating ? <p className="text-sm text-muted-foreground">{locMsg}</p> : <Alert variant="error">{locMsg}</Alert>)}

      <section data-testid="hero" className="border-2 border-border bg-lime-100 p-4 text-center text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
        {!state || now === null ? <p className="py-6 text-sm">{t.loading}</p> : state.phase === 'after' ? (
          <p className="py-4 text-xl font-black">{t.after(ramadan.year)}</p>
        ) : (
          <>
            {justBroke && <p data-testid="break-now" className="mb-2 text-lg font-black">{t.now(place.name)}</p>}
            <p data-testid="next-label" className="text-lg font-black uppercase tracking-wide">{state.phase === 'before' ? t.before : t.inText[state.next]}</p>
            <p data-testid="countdown" role="timer" className="text-5xl font-black tabular-nums sm:text-7xl">
              {left!.days > 0 && <span className="block text-3xl sm:text-5xl">{t.days(left!.days)} </span>}{left!.clock}
            </p>
            <p data-testid="next-sub" className="text-sm font-semibold">
              {state.phase === 'before' ? t.beforeSub(fmtDate(start), fmtTime(rows[0].times.imsak), zone)
                : <>{t.at(fmtTime((state.next === 'imsak' ? rows[state.day - 1].times : times!)[state.next]), zone)} · {(rows[state.day - 1].iso === todayIso ? t.day : t.tomorrow)(state.day, length)}</>}
            </p>
          </>
        )}
      </section>

      {times && todayIso && (
        <section className="space-y-2">
          <h2 className={h2}>{t.today} {place.name} ({zone})</h2>
          <p data-testid="today-date" className="text-sm">{weekday(todayIso)}, {fmtDate(todayIso)}{rows.some(r => r.iso === todayIso) && <b> · {rows.find(r => r.iso === todayIso)!.day} Ramadan {ramadan.year} H</b>}</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TABLE_COLUMNS.map(p => (
              <li key={p} data-testid={`time-${p}`} className={`border-2 border-border px-3 py-2 ${p === 'imsak' || p === 'maghrib' ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}>
                <span className="block text-xs font-bold uppercase tracking-wide">{t.names[p]}</span>
                <span className="font-mono text-xl tabular-nums">{fmtTime(times[p])}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-1 border-2 border-border p-3 text-sm">
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={remind} onChange={e => toggleRemind(e.target.checked)} /><Bell className="h-4 w-4" />{t.remind}</label>
        <p className="text-xs text-muted-foreground">{t.remindHint}</p>
        <div role="status">{rang && <p data-testid="reminder" className="font-black">{rang === 'imsak' ? t.imsakNow : t.now(place.name)}</p>}</div>
      </div>

      <section className="space-y-3">
        <h2 className={h2}>{t.table}</h2>
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="min-w-0 space-y-1"><label htmlFor={`${uid}-s`} className="block font-semibold">{t.start}</label>
            <select id={`${uid}-s`} value={start} onChange={e => changeDates(e.target.value, length)} className={select}>{ramadan.options.map(o => <option key={o} value={o}>{weekday(o)}, {fmtDate(o)}</option>)}</select></div>
          <div className="min-w-0 space-y-1"><label htmlFor={`${uid}-l`} className="block font-semibold">{t.length}</label>
            <select id={`${uid}-l`} value={length} onChange={e => changeDates(start, e.target.value === '29' ? 29 : 30)} className={select}>{([30, 29] as const).map(n => <option key={n} value={n}>{t.lengthOpt(n, fmtDate(addDays(start, n)))}</option>)}</select></div>
        </div>
        <p className="text-xs text-muted-foreground">{official}</p>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ihtiyat} onChange={e => changePlace(place, e.target.checked)} />{t.ihtiyat}</label>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" />{t.print}</Button>
          <Button variant="secondary" onClick={() => void savePdf()}><FileText className="h-4 w-4" />{t.pdf}</Button>
          <Button variant="secondary" onClick={() => void downloadService.download(new Blob([imsakiyahCsv(rows, L)], { type: 'text/csv' }), `${file}.csv`)}><Download className="h-4 w-4" />{t.csv}</Button>
        </div>
        {pdfError && <Alert variant="error">{t.pdfFail}</Alert>}
        <label className="flex items-center gap-2 text-sm sm:hidden"><input type="checkbox" checked={allCols} onChange={e => setAllCols(e.target.checked)} />{t.allCols}</label>
        <div className="overflow-x-auto border-2 border-border">
          <table data-testid="ramadan-table" className="w-full text-sm tabular-nums">
            <thead className="bg-muted text-left text-xs uppercase"><tr>{head.map((h, i) => <th key={h} className={`px-1 py-1 sm:px-2 ${i > 1 ? colClass(TABLE_COLUMNS[i - 2]) : ''}`}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.day} data-today={r.iso === todayIso || undefined} aria-current={r.iso === todayIso ? 'date' : undefined}
                  className={`border-t border-border ${r.iso === todayIso ? 'bg-lime-200 font-bold text-black dark:bg-lime-900/60 dark:text-white' : ''}`}>
                  <td className="px-1 py-1 font-bold sm:px-2">{r.day}</td>
                  <td className="whitespace-nowrap px-1 py-1 sm:px-2">{WEEKDAYS[L][r.weekday].slice(0, 3)}, {shortDate(r.iso)}</td>
                  {TABLE_COLUMNS.map(c => <td key={c} className={`px-1 py-1 font-mono sm:px-2 ${colClass(c)} ${c === 'imsak' || c === 'maghrib' ? 'font-bold' : ''}`}>{fmtTime(r.times[c])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t.method}</p>
      </section>

      <details className="border-2 border-border p-3 text-sm">
        <summary className="cursor-pointer font-bold">{t.prayers}</summary>
        <div className="mt-3 space-y-4">{prayer(t.niat, NIAT, t.niatMean)}{prayer(t.doa, DOA, t.doaMean)}<p className="text-xs text-muted-foreground">{t.wording}</p></div>
      </details>

      <p className="text-sm">{t.more} <a href={localizePath('/tools/jadwal-sholat', lang)} className="font-bold underline">{t.moreLink}</a></p>

      {/* The printed page: only the timetable, on one A4 sheet. It sits outside the page's own layout. */}
      {now !== null && createPortal(
        <div className="imsakiyah-print">
          <style>{`.imsakiyah-print{display:none}@media print{@page{size:A4 portrait;margin:12mm}html,body{background:#fff!important;min-height:0!important;height:auto!important}body>*:not(.imsakiyah-print){display:none!important}.imsakiyah-print{display:block;color:#000;font-size:10pt;line-height:1.25}.imsakiyah-print table{width:100%;border-collapse:collapse;margin:3mm 0}.imsakiyah-print th,.imsakiyah-print td{border:1px solid #000;padding:1mm 1.5mm;text-align:left}.imsakiyah-print h1{font-size:15pt;font-weight:800}.imsakiyah-print small{display:block;font-size:7.5pt}}`}</style>
          <h1>{t.title(yearText)}</h1>
          <p>{subtitle}</p>
          <table>
            <thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{rows.map(r => <tr key={r.day}><td>{r.day}</td><td>{WEEKDAYS[L][r.weekday]}, {shortDate(r.iso)}</td>{TABLE_COLUMNS.map(c => <td key={c}>{c === 'imsak' || c === 'maghrib' ? <b>{fmtTime(r.times[c])}</b> : fmtTime(r.times[c])}</td>)}</tr>)}</tbody>
          </table>
          <small>{t.method} {official}</small>
        </div>, document.body)}
    </div>
  );
}
