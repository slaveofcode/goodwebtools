// Prayer times (Kemenag RI convention) and Qibla direction, computed on the
// device from the sun's position — no network, works offline.
// Kemenag: Subuh at sun 20° below the horizon, Isya at 18°, Ashar Shafi'i
// (shadow = object + noon shadow), Imsak = Subuh − 10 min, and an ihtiyat
// (safety margin) of 2 minutes: later for prayers, earlier for sunrise. The
// published timetables also give Dzuhur a third minute, take sunrise and sunset
// at 1° below the horizon, and round sunrise down (fitted to the 2027 tables).

export type PrayerName = 'imsak' | 'subuh' | 'terbit' | 'dhuha' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya';
/** Minutes after local midnight. */
export type PrayerTimes = Record<PrayerName, number>;

export const PRAYER_ORDER: PrayerName[] = ['imsak', 'subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar', 'maghrib', 'isya'];
/** The five obligatory prayers. */
export const FARDU: PrayerName[] = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];

export interface PrayerOpts {
  /** Safety margin in minutes (Kemenag uses 2). */
  ihtiyat?: number;
  fajrAngle?: number;
  ishaAngle?: number;
}

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const fixAngle = (a: number) => a - 360 * Math.floor(a / 360);
const fixHour = (h: number) => h - 24 * Math.floor(h / 24);

function julian(y: number, m: number, d: number): number {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

/** Sun declination (degrees) and equation of time (hours) for a Julian date. */
function sunPosition(jd: number): { decl: number; eqt: number } {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g)));
  const e = 23.439 - 0.00000036 * D;
  const RA = deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15;
  const eqt = q / 15 - fixHour(RA);
  const decl = deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L))));
  return { decl, eqt: eqt > 12 ? eqt - 24 : eqt < -12 ? eqt + 24 : eqt };
}

/**
 * Prayer times for `date` (its calendar day) at lat/lng, in a fixed UTC offset
 * `tzHours` (WIB 7, WITA 8, WIT 9). Values are minutes after local midnight.
 */
export function prayerTimes(date: Date, lat: number, lng: number, tzHours: number, opts: PrayerOpts = {}): PrayerTimes {
  const ihtiyat = opts.ihtiyat ?? 2;
  const fajrAngle = opts.fajrAngle ?? 20;
  const ishaAngle = opts.ishaAngle ?? 18;
  // Without the margin these are the plain astronomical times.
  const official = ihtiyat > 0;
  const horizon = official ? 1 : 0.833;
  const jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);

  // Each time is refined once with the sun's position at its own approximate moment.
  const noon = (h: number) => {
    const { eqt } = sunPosition(jd + h / 24);
    return fixHour(12 - eqt);
  };
  const hourAngleTime = (angle: number, h: number, ccw: boolean) => {
    const { decl } = sunPosition(jd + h / 24);
    const n = noon(h);
    const cosT = (-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(lat))) / (Math.cos(rad(decl)) * Math.cos(rad(lat)));
    const t = deg(Math.acos(Math.max(-1, Math.min(1, cosT)))) / 15;
    return n + (ccw ? -t : t);
  };
  const asrTime = (h: number) => {
    const { decl } = sunPosition(jd + h / 24);
    const angle = -deg(Math.atan(1 / (1 + Math.tan(rad(Math.abs(lat - decl))))));
    return hourAngleTime(angle, h, false);
  };
  const twice = (f: (h: number) => number, guess: number) => f(f(guess));

  const local = {
    subuh: twice(h => hourAngleTime(fajrAngle, h, true), 5),
    terbit: twice(h => hourAngleTime(horizon, h, true), 6),
    dzuhur: twice(noon, 12),
    ashar: twice(asrTime, 13),
    maghrib: twice(h => hourAngleTime(horizon, h, false), 18),
    isya: twice(h => hourAngleTime(ishaAngle, h, false), 18),
  };
  // Clock time = solar time + time-zone offset − longitude offset.
  const toMin = (h: number) => (h + tzHours - lng / 15) * 60;
  const subuh = toMin(local.subuh) + ihtiyat;
  const sunrise = toMin(local.terbit) - ihtiyat;
  const terbit = official ? Math.floor(sunrise) : sunrise;
  return {
    imsak: subuh - 10,
    subuh,
    terbit,
    // Dhuha: when the sun is 4.5° above the horizon (a common Kemenag reference).
    dhuha: toMin(twice(h => hourAngleTime(-4.5, h, true), 7)) + ihtiyat,
    dzuhur: toMin(local.dzuhur) + ihtiyat + (official ? 1 : 0),
    ashar: toMin(local.ashar) + ihtiyat,
    maghrib: toMin(local.maghrib) + ihtiyat,
    isya: toMin(local.isya) + ihtiyat,
  };
}

/** Minutes → "HH:MM", rounding any seconds up (as Kemenag schedules do). */
export function fmtTime(min: number): string {
  const m = Math.ceil(min - 1e-6);
  const h = Math.floor((((m % 1440) + 1440) % 1440) / 60);
  return `${String(h).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`;
}

const KAABA = { lat: 21.4225, lng: 39.8262 };

/** Direction of the Kaaba from lat/lng, degrees clockwise from true north. */
export function qiblaBearing(lat: number, lng: number): number {
  const φ = rad(lat), Δλ = rad(KAABA.lng - lng), φk = rad(KAABA.lat);
  const y = Math.sin(Δλ);
  const x = Math.cos(φ) * Math.tan(φk) - Math.sin(φ) * Math.cos(Δλ);
  return fixAngle(deg(Math.atan2(y, x)));
}

/** The next of the five prayers after `nowMin` (minutes after midnight). */
export function nextPrayer(t: PrayerTimes, nowMin: number): { name: PrayerName; at: number; tomorrow: boolean } {
  for (const name of FARDU) if (Math.ceil(t[name]) > nowMin) return { name, at: t[name], tomorrow: false };
  return { name: 'subuh', at: t.subuh, tomorrow: true };
}

export interface City { name: string; province: string; lat: number; lng: number; tz: 7 | 8 | 9 }

/** Every province capital plus the largest cities. tz: WIB 7, WITA 8, WIT 9. */
export const CITIES: City[] = [
  { name: 'Banda Aceh', province: 'Aceh', lat: 5.5483, lng: 95.3238, tz: 7 },
  { name: 'Medan', province: 'Sumatera Utara', lat: 3.5952, lng: 98.6722, tz: 7 },
  { name: 'Padang', province: 'Sumatera Barat', lat: -0.9471, lng: 100.4172, tz: 7 },
  { name: 'Pekanbaru', province: 'Riau', lat: 0.5071, lng: 101.4478, tz: 7 },
  { name: 'Tanjung Pinang', province: 'Kepulauan Riau', lat: 0.9186, lng: 104.4554, tz: 7 },
  { name: 'Batam', province: 'Kepulauan Riau', lat: 1.0456, lng: 104.0305, tz: 7 },
  { name: 'Jambi', province: 'Jambi', lat: -1.6101, lng: 103.6131, tz: 7 },
  { name: 'Palembang', province: 'Sumatera Selatan', lat: -2.9761, lng: 104.7754, tz: 7 },
  { name: 'Pangkal Pinang', province: 'Kepulauan Bangka Belitung', lat: -2.1316, lng: 106.1169, tz: 7 },
  { name: 'Bengkulu', province: 'Bengkulu', lat: -3.8004, lng: 102.2655, tz: 7 },
  { name: 'Bandar Lampung', province: 'Lampung', lat: -5.3971, lng: 105.2668, tz: 7 },
  { name: 'Jakarta', province: 'DKI Jakarta', lat: -6.2088, lng: 106.8456, tz: 7 },
  { name: 'Bogor', province: 'Jawa Barat', lat: -6.5971, lng: 106.806, tz: 7 },
  { name: 'Depok', province: 'Jawa Barat', lat: -6.4025, lng: 106.7942, tz: 7 },
  { name: 'Bekasi', province: 'Jawa Barat', lat: -6.2383, lng: 106.9756, tz: 7 },
  { name: 'Tangerang', province: 'Banten', lat: -6.1783, lng: 106.6319, tz: 7 },
  { name: 'Serang', province: 'Banten', lat: -6.12, lng: 106.1503, tz: 7 },
  { name: 'Bandung', province: 'Jawa Barat', lat: -6.9175, lng: 107.6191, tz: 7 },
  { name: 'Cirebon', province: 'Jawa Barat', lat: -6.732, lng: 108.5523, tz: 7 },
  { name: 'Tasikmalaya', province: 'Jawa Barat', lat: -7.3274, lng: 108.2207, tz: 7 },
  { name: 'Semarang', province: 'Jawa Tengah', lat: -6.9667, lng: 110.4167, tz: 7 },
  { name: 'Surakarta (Solo)', province: 'Jawa Tengah', lat: -7.5755, lng: 110.8243, tz: 7 },
  { name: 'Yogyakarta', province: 'DI Yogyakarta', lat: -7.7956, lng: 110.3695, tz: 7 },
  { name: 'Surabaya', province: 'Jawa Timur', lat: -7.2575, lng: 112.7521, tz: 7 },
  { name: 'Malang', province: 'Jawa Timur', lat: -7.9666, lng: 112.6326, tz: 7 },
  { name: 'Pontianak', province: 'Kalimantan Barat', lat: -0.0263, lng: 109.3425, tz: 7 },
  { name: 'Palangka Raya', province: 'Kalimantan Tengah', lat: -2.2161, lng: 113.9135, tz: 7 },
  { name: 'Banjarbaru', province: 'Kalimantan Selatan', lat: -3.4572, lng: 114.8101, tz: 8 },
  { name: 'Banjarmasin', province: 'Kalimantan Selatan', lat: -3.3186, lng: 114.5944, tz: 8 },
  { name: 'Samarinda', province: 'Kalimantan Timur', lat: -0.5022, lng: 117.1536, tz: 8 },
  { name: 'Balikpapan', province: 'Kalimantan Timur', lat: -1.2379, lng: 116.8529, tz: 8 },
  { name: 'Tanjung Selor', province: 'Kalimantan Utara', lat: 2.8375, lng: 117.3653, tz: 8 },
  { name: 'Denpasar', province: 'Bali', lat: -8.6705, lng: 115.2126, tz: 8 },
  { name: 'Mataram', province: 'Nusa Tenggara Barat', lat: -8.5833, lng: 116.1167, tz: 8 },
  { name: 'Kupang', province: 'Nusa Tenggara Timur', lat: -10.1772, lng: 123.607, tz: 8 },
  { name: 'Manado', province: 'Sulawesi Utara', lat: 1.4748, lng: 124.8421, tz: 8 },
  { name: 'Gorontalo', province: 'Gorontalo', lat: 0.5435, lng: 123.0568, tz: 8 },
  { name: 'Palu', province: 'Sulawesi Tengah', lat: -0.8917, lng: 119.8707, tz: 8 },
  { name: 'Mamuju', province: 'Sulawesi Barat', lat: -2.6748, lng: 118.8885, tz: 8 },
  { name: 'Makassar', province: 'Sulawesi Selatan', lat: -5.1477, lng: 119.4327, tz: 8 },
  { name: 'Kendari', province: 'Sulawesi Tenggara', lat: -3.9985, lng: 122.513, tz: 8 },
  { name: 'Ambon', province: 'Maluku', lat: -3.6954, lng: 128.1814, tz: 9 },
  { name: 'Sofifi', province: 'Maluku Utara', lat: 0.737, lng: 127.559, tz: 9 },
  { name: 'Ternate', province: 'Maluku Utara', lat: 0.7906, lng: 127.3842, tz: 9 },
  { name: 'Jayapura', province: 'Papua', lat: -2.5337, lng: 140.7181, tz: 9 },
  { name: 'Manokwari', province: 'Papua Barat', lat: -0.8615, lng: 134.062, tz: 9 },
  { name: 'Sorong', province: 'Papua Barat Daya', lat: -0.8762, lng: 131.2558, tz: 9 },
  { name: 'Nabire', province: 'Papua Tengah', lat: -3.3667, lng: 135.4833, tz: 9 },
  { name: 'Wamena', province: 'Papua Pegunungan', lat: -4.095, lng: 138.9437, tz: 9 },
  { name: 'Merauke', province: 'Papua Selatan', lat: -8.4932, lng: 140.4018, tz: 9 },
];

/** The device's UTC offset in hours on `date` (for "use my location": you're there, so your clock's zone is right). */
export function deviceUtcOffset(date: Date): number {
  return -date.getTimezoneOffset() / 60;
}

/** A month of prayer times (month 1–12), one row per day. */
export function monthTimetable(year: number, month: number, lat: number, lng: number, tzHours: number, opts: PrayerOpts = {}): { day: number; times: PrayerTimes }[] {
  const days = new Date(year, month, 0).getDate();
  return Array.from({ length: days }, (_, i) => ({ day: i + 1, times: prayerTimes(new Date(year, month - 1, i + 1), lat, lng, tzHours, opts) }));
}

/** A month timetable as CSV (Indonesian column names, as on mosque schedules). */
export function timetableCsv(rows: { day: number; times: PrayerTimes }[]): string {
  const head = ['Tanggal', 'Imsak', 'Subuh', 'Terbit', 'Dhuha', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'];
  return [head.join(','), ...rows.map(r => [r.day, ...PRAYER_ORDER.map(p => fmtTime(r.times[p]))].join(','))].join('\n');
}
