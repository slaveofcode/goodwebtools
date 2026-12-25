/**
 * When Ramadan starts and ends, for any year, so the imsakiyah page never runs out.
 * A Hijri month begins the day after the first sunset at which the new crescent meets
 * the MABIMS criterion used by Kemenag since 2022 (moon at least 3° high, elongation
 * at least 6.4°) somewhere in Indonesia. The government still decides at the sidang
 * isbat, so these are expected dates. Checked against every decision of 2022–2026.
 * Sun and moon positions: main terms of Meeus, Astronomical Algorithms, ch. 25 and 47.
 */
import { prayerTimes } from './prayer.lib';
import { gregorianFromHijri, isoDate } from './hijri.lib';

const DAY = 86_400_000;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const sin = (d: number) => Math.sin(rad(d));
const cos = (d: number) => Math.cos(rad(d));
const shift = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// Multiples of D, M, M', F and the coefficient in millionths of a degree.
const LON = [
  [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618], [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332],
  [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066], [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720],
  [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528], [0, 0, 1, -2, 10980], [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034],
  [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888], [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163],
];
const LAT = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271],
  [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324], [2, 0, 1, 1, 4200],
];

export interface Crescent { altitude: number; elongation: number; /** Moon minus sun longitude, −180…180. */ age: number }

/** The moon at sunset (WIB day `iso`) seen from a place. */
export function crescentAt(iso: string, lat: number, lng: number): Crescent {
  const [y, m, d] = iso.split('-').map(Number);
  const sunset = prayerTimes(new Date(y, m - 1, d), lat, lng, 7, { ihtiyat: 0 }).maghrib;
  const ut = Date.parse(`${iso}T00:00:00Z`) + (sunset - 420) * 60_000;
  const days = ut / DAY + 2440587.5 - 2451545;
  const T = (days + 75 / 86_400) / 36_525; // about 75 s between clock and dynamical time
  const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T;
  const Mm = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
  const sum = (terms: number[][]) => terms.reduce((a, [i, j, k, l, c]) => a + c * sin(i * D + j * M + k * Mm + l * F), 0) / 1e6;
  const moonLon = 218.3164477 + 481267.88123421 * T + sum(LON);
  const moonLat = sum(LAT);
  const sunLon = 280.46646 + 36000.76983 * T + 1.914602 * sin(M) + 0.019993 * sin(2 * M) - 0.00569;
  const age = ((moonLon - sunLon + 180) % 360 + 360) % 360 - 180;

  const eps = 23.4393 - 0.013 * T;
  const ra = deg(Math.atan2(sin(moonLon) * cos(eps) - Math.tan(rad(moonLat)) * sin(eps), cos(moonLon)));
  const dec = deg(Math.asin(sin(moonLat) * cos(eps) + cos(moonLat) * sin(eps) * sin(moonLon)));
  const hour = 280.46061837 + 360.98564736629 * days + lng - ra;
  const geo = deg(Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(hour)));
  const parallax = 0.9508 + 0.0518 * cos(Mm);
  return { altitude: geo - parallax * cos(geo), elongation: deg(Math.acos(cos(moonLat) * cos(age))), age };
}

// The western edge of the country, where the crescent is oldest and highest, starting
// with Benggala, the westernmost island (it decided 1 Ramadan 1446 by a hair).
const WEST: [number, number][] = [[5.79, 94.97], [-0.95, 100.35], [-3.8, 102.26], [-7.03, 106.54]];
const visible = (iso: string) => WEST.some(([lat, lng]) => { const c = crescentAt(iso, lat, lng); return c.age > 0 && c.age < 60 && c.altitude >= 3 && c.elongation >= 6.4; });

export function hijriMonthStart(year: number, month: number): string {
  let eve = shift(isoDate(gregorianFromHijri(year, month, 1)!), -4);
  for (let i = 0; i < 8; i++, eve = shift(eve, 1)) if (visible(eve)) return shift(eve, 1);
  return isoDate(gregorianFromHijri(year, month, 1)!);
}

export interface Ramadan {
  /** Hijri year. */
  year: number;
  /** Gregorian year(s): "2027", or "2030–2031" when it runs over New Year. */
  label: string;
  start: string;
  length: 29 | 30;
  /** First days to choose from. */
  options: string[];
  /** True once the dates were checked against the published calendars. */
  published: boolean;
}

const cache = new Map<number, Ramadan>();

export function ramadanOf(year: number): Ramadan {
  const hit = cache.get(year);
  if (hit) return hit;
  const start = hijriMonthStart(year, 9);
  const length = (Date.parse(hijriMonthStart(year, 10)) - Date.parse(start)) / DAY >= 30 ? 30 : 29;
  const published = year === 1448;
  const [a, b] = [start.slice(0, 4), shift(start, length - 1).slice(0, 4)];
  const r: Ramadan = { year, label: a === b ? a : `${a}–${b}`, start, length, published, options: published ? [start, shift(start, 1)] : [shift(start, -1), start, shift(start, 1)] };
  cache.set(year, r);
  return r;
}

/** Days the finished Ramadan stays on the page, counted from the expected Idulfitri. */
const EID_DAYS = 7;

/** The Ramadan to show at a moment: the current or coming one, switching a week after Idulfitri. */
export function ramadanAt(now: number): Ramadan {
  const today = new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);
  let year = Math.floor((Number(today.slice(0, 4)) - 622) * 1.0307) - 1;
  while (shift(ramadanOf(year).start, ramadanOf(year).length + EID_DAYS) <= today) year++;
  return ramadanOf(year);
}
