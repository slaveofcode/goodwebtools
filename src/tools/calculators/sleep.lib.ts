/**
 * Bed and wake times in whole sleep cycles. Pure; times are minutes after midnight.
 */

export interface SleepOption {
  cycles: number;
  /** Clock time to go to bed or to wake up. */
  time: number;
  /** Days from the given time: -1 the evening before, 1 the next morning. */
  dayShift: number;
  /** Minutes asleep. */
  sleep: number;
}

const DAY = 1440;
const CYCLES = [3, 4, 5, 6, 7];
const wrap = (m: number) => ((m % DAY) + DAY) % DAY;

/** When to go to bed to wake at `wake`, longest night first. */
export function bedtimes(wake: number, fallAsleep: number, cycle: number): SleepOption[] {
  return [...CYCLES].reverse().map(cycles => {
    const t = wake - fallAsleep - cycles * cycle;
    return { cycles, time: wrap(t), dayShift: Math.floor(t / DAY), sleep: cycles * cycle };
  });
}

/** When to wake after going to bed at `bed`, shortest night first. */
export function wakeTimes(bed: number, fallAsleep: number, cycle: number): SleepOption[] {
  return CYCLES.map(cycles => {
    const t = bed + fallAsleep + cycles * cycle;
    return { cycles, time: wrap(t), dayShift: Math.floor(t / DAY), sleep: cycles * cycle };
  });
}

export type AgeId = 'newborn' | 'infant' | 'toddler' | 'preschool' | 'school' | 'teen' | 'adult' | 'older';
export interface AgeGroup { id: AgeId; min: number; max: number }

/**
 * Hours in 24, naps included for the young ones. 4 months to 18 years: AASM 2016.
 * Newborns, adults and older adults: National Sleep Foundation 2015 (AASM/SRS
 * also say 7 hours or more for adults).
 */
export const AGE_GROUPS: AgeGroup[] = [
  { id: 'newborn', min: 14, max: 17 },
  { id: 'infant', min: 12, max: 16 },
  { id: 'toddler', min: 11, max: 14 },
  { id: 'preschool', min: 10, max: 13 },
  { id: 'school', min: 9, max: 12 },
  { id: 'teen', min: 8, max: 10 },
  { id: 'adult', min: 7, max: 9 },
  { id: 'older', min: 7, max: 8 },
];

export function rate(sleep: number, g: AgeGroup): 'short' | 'good' | 'long' {
  return sleep < g.min * 60 ? 'short' : sleep > g.max * 60 ? 'long' : 'good';
}

/** "06:05" → 365, or null. */
export function parseClock(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function formatClock(min: number, sep = ':'): string {
  const m = wrap(Math.round(min));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}${sep}${String(m % 60).padStart(2, '0')}`;
}
