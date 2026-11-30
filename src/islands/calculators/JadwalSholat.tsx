import { useEffect, useMemo, useState } from 'react';
import { Compass, Download, LocateFixed, Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { downloadService } from '@/services/download';
import {
  CITIES, PRAYER_ORDER, FARDU, prayerTimes, monthTimetable, timetableCsv, fmtTime, nextPrayer, qiblaBearing, deviceUtcOffset,
  type PrayerName,
} from '@/tools/calculators/prayer.lib';
import type { Lang } from '@/i18n/config';

const NAMES: Record<PrayerName, string> = {
  imsak: 'Imsak', subuh: 'Subuh', terbit: 'Terbit', dhuha: 'Dhuha', dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib', isya: 'Isya',
};
const TZ_NAME: Record<number, string> = { 7: 'WIB', 8: 'WITA', 9: 'WIT' };

const TR: Record<Lang, {
  intro: string; city: string; myLocation: string; locating: string; locDenied: string; myPlace: string; ihtiyat: string; ihtiyatHint: string;
  today: string; next: (name: string, inText: string) => string; tomorrow: string; month: string; print: string; csv: string; date: string;
  qibla: string; qiblaText: (deg: string) => string; compass: string; compassOn: string; compassNone: string; turn: string; hijriNote: string;
  method: string;
}> = {
  en: {
    intro: 'Prayer times for any city in Indonesia (or your current location) and the Qibla direction, calculated on your device with the Kemenag RI method. Works offline; your location never leaves your device.',
    city: 'City', myLocation: 'Use my location', locating: 'Finding your location…', locDenied: 'Location access was blocked — pick a city instead.',
    myPlace: 'My location', ihtiyat: 'Kemenag safety margin (ihtiyat, 2 min)', ihtiyatHint: 'Adds 2 minutes to each prayer time (sunrise 2 minutes earlier), as official Kemenag schedules do.',
    today: 'Today', next: (n, t) => `Next: ${n} in ${t}`, tomorrow: 'tomorrow', month: 'Monthly schedule', print: 'Print', csv: 'Download CSV', date: 'Date',
    qibla: 'Qibla direction', qiblaText: d => `${d}° from true north (clockwise)`, compass: 'Use compass', compassOn: 'Turn your phone until the arrow points up.',
    compassNone: 'No compass on this device — use the degrees with a compass app, or face the angle shown from north.', turn: 'Qibla',
    hijriNote: 'Hijri date is approximate (±1 day); official dates are set by Kemenag.',
    method: 'Method: Kemenag RI — Subuh 20°, Isya 18°, Ashar Shafi’i, Imsak 10 minutes before Subuh.',
  },
  id: {
    intro: 'Jadwal sholat untuk kota mana pun di Indonesia (atau lokasi Anda sekarang) dan arah kiblat, dihitung di perangkat Anda dengan metode Kemenag RI. Bekerja offline; lokasi Anda tidak pernah keluar dari perangkat.',
    city: 'Kota', myLocation: 'Pakai lokasi saya', locating: 'Mencari lokasi Anda…', locDenied: 'Akses lokasi diblokir — pilih kota saja.',
    myPlace: 'Lokasi saya', ihtiyat: 'Ihtiyat Kemenag (2 menit)', ihtiyatHint: 'Menambah 2 menit pada setiap waktu sholat (terbit 2 menit lebih awal), seperti jadwal resmi Kemenag.',
    today: 'Hari ini', next: (n, t) => `Berikutnya: ${n} dalam ${t}`, tomorrow: 'besok', month: 'Jadwal sebulan', print: 'Cetak', csv: 'Unduh CSV', date: 'Tgl',
    qibla: 'Arah kiblat', qiblaText: d => `${d}° dari utara sejati (searah jarum jam)`, compass: 'Pakai kompas', compassOn: 'Putar ponsel sampai panah menunjuk ke atas.',
    compassNone: 'Perangkat ini tidak punya kompas — pakai derajatnya dengan aplikasi kompas, atau hadap ke sudut yang ditampilkan dari utara.', turn: 'Kiblat',
    hijriNote: 'Tanggal Hijriah perkiraan (±1 hari); tanggal resmi ditetapkan Kemenag.',
    method: 'Metode: Kemenag RI — Subuh 20°, Isya 18°, Ashar Syafi’i, Imsak 10 menit sebelum Subuh.',
  },
};

interface Place { name: string; lat: number; lng: number; tz: number }
const STORE = 'gwt-jadwal-sholat';
const load = (): { place?: Place; ihtiyat?: boolean } => { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } };
const save = (v: object) => { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch { /* private mode */ } };

/** Now, as minutes after midnight in the place's time zone, and that day's date. */
function nowIn(tz: number): { date: Date; min: number } {
  const utc = Date.now();
  const local = new Date(utc + tz * 3600_000);
  return { date: new Date(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()), min: local.getUTCHours() * 60 + local.getUTCMinutes() + local.getUTCSeconds() / 60 };
}

const hijri = (d: Date, lang: Lang) => {
  try { return new Intl.DateTimeFormat(`${lang === 'id' ? 'id' : 'en'}-u-ca-islamic-civil`, { day: 'numeric', month: 'long', year: 'numeric' }).format(d); } catch { return ''; }
};

export default function JadwalSholat({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const jakarta = CITIES.find(c => c.name === 'Jakarta')!;
  const [place, setPlace] = useState<Place>(jakarta);
  const [ihtiyat, setIhtiyat] = useState(true);
  const [tick, setTick] = useState(0);
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [locMsg, setLocMsg] = useState('');
  const [heading, setHeading] = useState<number | null>(null);
  const [compassMsg, setCompassMsg] = useState('');

  useEffect(() => { const s = load(); if (s.place) setPlace(s.place); if (typeof s.ihtiyat === 'boolean') setIhtiyat(s.ihtiyat); }, []);
  useEffect(() => { save({ place, ihtiyat }); }, [place, ihtiyat]);
  useEffect(() => { const id = window.setInterval(() => setTick(x => x + 1), 30_000); return () => window.clearInterval(id); }, []);

  const opts = { ihtiyat: ihtiyat ? 2 : 0 };
  // `tick` re-reads the clock every 30 s.
  const now = useMemo(() => nowIn(place.tz), [place.tz, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = useMemo(() => prayerTimes(now.date, place.lat, place.lng, place.tz, opts), [now.date.getTime(), place, ihtiyat]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = nextPrayer(today, now.min);
  const nextAt = next.tomorrow ? prayerTimes(new Date(now.date.getTime() + 86_400_000), place.lat, place.lng, place.tz, opts).subuh + 1440 : next.at;
  const left = Math.max(0, Math.ceil(nextAt - now.min));
  const h = Math.floor(left / 60), m = left % 60;
  const leftText = lang === 'id' ? `${h ? `${h} jam ` : ''}${m} menit` : `${h ? `${h}h ` : ''}${m}m`;
  const rows = useMemo(() => monthTimetable(year, month, place.lat, place.lng, place.tz, opts), [year, month, place, ihtiyat]); // eslint-disable-line react-hooks/exhaustive-deps
  const bearing = qiblaBearing(place.lat, place.lng);

  const locate = () => {
    if (!navigator.geolocation) { setLocMsg(t.locDenied); return; }
    setLocMsg(t.locating);
    navigator.geolocation.getCurrentPosition(
      pos => { setPlace({ name: t.myPlace, lat: +pos.coords.latitude.toFixed(4), lng: +pos.coords.longitude.toFixed(4), tz: deviceUtcOffset(new Date()) }); setLocMsg(''); },
      () => setLocMsg(t.locDenied),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 600_000 },
    );
  };

  const startCompass = async () => {
    type DOE = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
    const D = (typeof DeviceOrientationEvent !== 'undefined' ? DeviceOrientationEvent : null) as DOE | null;
    if (!D) { setCompassMsg(t.compassNone); return; }
    try { if (D.requestPermission && (await D.requestPermission()) !== 'granted') { setCompassMsg(t.compassNone); return; } } catch { setCompassMsg(t.compassNone); return; }
    const onOrient = (e: DeviceOrientationEvent & { webkitCompassHeading?: number }) => {
      const h = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : e.absolute && e.alpha !== null ? 360 - e.alpha : null;
      if (h !== null) setHeading(h);
    };
    window.addEventListener('deviceorientationabsolute', onOrient as EventListener);
    window.addEventListener('deviceorientation', onOrient as EventListener);
    setCompassMsg(t.compassOn);
    window.setTimeout(() => setHeading(h => { if (h === null) setCompassMsg(t.compassNone); return h; }), 3000);
  };

  const cityValue = CITIES.some(c => c.name === place.name && c.lat === place.lat) ? place.name : '';
  const zone = TZ_NAME[place.tz] ?? `UTC${place.tz >= 0 ? '+' : ''}${place.tz}`;
  const monthName = (m: number) => new Intl.DateTimeFormat(lang === 'id' ? 'id' : 'en', { month: 'long' }).format(new Date(2027, m - 1, 1));

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground print:hidden">{t.intro}</p>

      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-bold uppercase tracking-wide text-muted-foreground">{t.city}</span>
          <select aria-label={t.city} value={cityValue} onChange={e => { const c = CITIES.find(x => x.name === e.target.value); if (c) setPlace(c); }}
            className="h-10 border-2 border-border bg-muted px-2 text-sm">
            {!cityValue && <option value="">{place.name}</option>}
            {CITIES.map(c => <option key={c.name} value={c.name}>{c.name} — {c.province}</option>)}
          </select>
        </label>
        <Button variant="secondary" onClick={locate}><LocateFixed className="h-4 w-4" />{t.myLocation}</Button>
        <label className="flex items-center gap-2 text-sm" title={t.ihtiyatHint}>
          <input type="checkbox" checked={ihtiyat} onChange={e => setIhtiyat(e.target.checked)} />{t.ihtiyat}
        </label>
      </div>
      {locMsg && (locMsg === t.locating ? <p className="text-sm text-muted-foreground">{locMsg}</p> : <Alert variant="error">{locMsg}</Alert>)}

      <section className="border-2 border-border print:hidden">
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-border bg-muted px-3 py-2">
          <h2 className="text-sm font-black uppercase tracking-wide">{t.today} · {place.name} ({zone})</h2>
          <span className="text-xs text-muted-foreground">
            {new Intl.DateTimeFormat(lang === 'id' ? 'id' : 'en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now.date)} · {hijri(now.date, lang)}
          </span>
        </header>
        <p data-testid="next-prayer" className="px-3 pt-3 text-lg font-black">{t.next(NAMES[next.name], leftText)}</p>
        <ul className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4">
          {PRAYER_ORDER.map(p => (
            <li key={p} data-testid={`time-${p}`}
              className={`border-2 border-border px-3 py-2 ${p === next.name && !next.tomorrow ? 'bg-accent text-accent-foreground' : FARDU.includes(p) ? 'bg-background' : 'bg-muted'}`}>
              <span className="block text-xs font-bold uppercase tracking-wide">{NAMES[p]}</span>
              <span className="font-mono text-xl tabular-nums">{fmtTime(today[p])}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-4 border-2 border-border p-3 sm:grid-cols-[auto_1fr] print:hidden">
        <svg viewBox="-60 -60 120 120" width="160" height="160" role="img" aria-label={`${t.qibla} ${bearing.toFixed(1)}°`}
          style={{ transform: heading !== null ? `rotate(${-heading}deg)` : undefined }} className="mx-auto transition-transform">
          <circle r="56" fill="none" stroke="currentColor" strokeWidth="3" />
          {['N', 'E', 'S', 'W'].map((d, i) => (
            <text key={d} x={Math.sin((i * Math.PI) / 2) * 44} y={-Math.cos((i * Math.PI) / 2) * 44 + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor">{lang === 'id' ? ['U', 'T', 'S', 'B'][i] : d}</text>
          ))}
          <g transform={`rotate(${bearing})`}>
            <line y1="8" y2="-46" stroke="#7c3aed" strokeWidth="5" strokeLinecap="round" />
            <polygon points="0,-54 -8,-38 8,-38" fill="#7c3aed" />
          </g>
        </svg>
        <div className="space-y-2">
          <h2 className="text-sm font-black uppercase tracking-wide">{t.qibla}</h2>
          <p data-testid="qibla" className="font-mono text-2xl tabular-nums">{bearing.toFixed(1)}°</p>
          <p className="text-sm">{t.qiblaText(bearing.toFixed(1))}</p>
          <Button variant="secondary" onClick={() => void startCompass()}><Compass className="h-4 w-4" />{t.compass}</Button>
          {compassMsg && <p className="text-xs text-muted-foreground">{compassMsg}</p>}
        </div>
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <h2 className="mr-auto text-sm font-black uppercase tracking-wide">{t.month}</h2>
          <select aria-label="Month" value={month} onChange={e => setMonth(+e.target.value)} className="h-10 border-2 border-border bg-muted px-2 text-sm">
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthName(i + 1)}</option>)}
          </select>
          <input type="number" aria-label="Year" value={year} min={1900} max={2100} onChange={e => setYear(+e.target.value || year)} className="h-10 w-24 border-2 border-border bg-muted px-2 text-sm" />
          <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" />{t.print}</Button>
          <Button variant="secondary" onClick={() => downloadService.download(new Blob([timetableCsv(rows)], { type: 'text/csv' }), `jadwal-sholat-${place.name.toLowerCase().replace(/\W+/g, '-')}-${year}-${String(month).padStart(2, '0')}.csv`)}>
            <Download className="h-4 w-4" />{t.csv}
          </Button>
        </div>
        <h2 className="hidden text-lg font-black print:block">{t.month}: {place.name} ({zone}) — {monthName(month)} {year}</h2>
        <div className="overflow-x-auto">
          <table data-testid="month-table" className="w-full border-2 border-border text-sm tabular-nums">
            <thead className="bg-muted">
              <tr><th className="px-2 py-1 text-left">{t.date}</th>{PRAYER_ORDER.map(p => <th key={p} className="px-2 py-1 text-left">{NAMES[p]}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const isToday = year === now.date.getFullYear() && month === now.date.getMonth() + 1 && r.day === now.date.getDate();
                return (
                  <tr key={r.day} className={`border-t border-border ${isToday ? 'bg-accent/20 font-bold' : ''}`}>
                    <td className="px-2 py-1">{r.day}</td>
                    {PRAYER_ORDER.map(p => <td key={p} className="px-2 py-1 font-mono">{fmtTime(r.times[p])}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t.method} {t.hijriNote}</p>
      </section>
    </div>
  );
}
