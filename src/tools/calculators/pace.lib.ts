/**
 * Running pace, time and distance. Pure; kilometres and seconds.
 */

export const KM_PER_MILE = 1.609344;

export const RACES = [
  { id: 'mile', km: KM_PER_MILE },
  { id: '3k', km: 3 },
  { id: '5k', km: 5 },
  { id: '10k', km: 10 },
  { id: '15k', km: 15 },
  { id: 'half', km: 21.0975 },
  { id: 'full', km: 42.195 },
  { id: '50k', km: 50 },
] as const;

/**
 * "5:30" → 330 s, "1:45:00" → 6300 s, "45" → 45 minutes. Dots, spaces and quote
 * marks also separate the parts. Null when it is no time above zero.
 */
export function parseTime(input: string): number | null {
  if (/[a-z-]/i.test(input)) return null;
  const parts = input.split(/\D+/).filter(Boolean).map(Number);
  if (parts.length < 1 || parts.length > 3) return null;
  if (parts.slice(1).some(p => p > 59)) return null;
  const sec = parts.length === 1 ? parts[0] * 60 : parts.reduce((a, p) => a * 60 + p, 0);
  return sec > 0 && sec < 1000 * 3600 ? sec : null;
}

export function formatTime(sec: number): string {
  const s = Math.round(sec);
  const p = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
}

export interface Run { km: number; sec: number; secPerKm: number }

/** Any two of distance, time and pace give the third. */
export function solve({ km, sec, secPerKm }: Partial<Run>): Run | null {
  const ok = (n: number | undefined): n is number => n !== undefined && n > 0 && Number.isFinite(n);
  if (ok(km) && ok(secPerKm)) return { km, secPerKm, sec: km * secPerKm };
  if (ok(km) && ok(sec)) return { km, sec, secPerKm: sec / km };
  if (ok(sec) && ok(secPerKm)) return { sec, secPerKm, km: sec / secPerKm };
  return null;
}

export const kmPerHour = (secPerKm: number): number => 3600 / secPerKm;
export const paceForSpeed = (kmh: number): number => 3600 / kmh;

export interface Split { at: number; lap: number; total: number }

/**
 * Clock time at every `step` km and at the finish. With `negative` (percent) the
 * first half is run that much slower than the second; the finish time stays.
 */
export function splits(km: number, secPerKm: number, step: number, negative = 0): Split[] {
  const r = 1 + negative / 100, half = km / 2;
  const fast = (2 * secPerKm) / (1 + r), slow = fast * r;
  const clock = (d: number) => (d <= half ? d * slow : half * slow + (d - half) * fast);
  const out: Split[] = [];
  for (let i = 1; out.length < 500; i++) {
    const last = i * step >= km - 1e-6;
    const at = last ? km : i * step;
    const total = clock(at);
    out.push({ at, total, lap: total - (out[out.length - 1]?.total ?? 0) });
    if (last) break;
  }
  return out;
}

/** Riegel (American Scientist, 1981): time grows with distance to the power 1.06. */
export const riegel = (sec: number, km: number, toKm: number, power = 1.06): number => sec * (toKm / km) ** power;
/** Riegel described efforts between 3.5 and 230 minutes. */
export const RIEGEL_RANGE = [210, 13800] as const;
