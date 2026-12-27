/** Fuel cost of a trip, with toll, parking and a share per person. Pure. */
import { pos } from './calc-num';

export type UseUnit = 'kmpl' | 'l100';
export const kmPerLitre = (use: number, unit: UseUnit): number => (unit === 'l100' ? (pos(use) ? 100 / use : 0) : pos(use));

export interface Trip { /** One way, km. */ distance: number; roundTrip: boolean; use: number; unit: UseUnit; price: number; /** One way. */ toll: number; /** Parking and other costs for the whole trip. */ other: number; people: number }
export interface TripResult { km: number; litres: number; fuel: number; toll: number; other: number; total: number; perPerson: number; perKm: number }

/** Null until distance, consumption and price are filled in. */
export function tripCost(t: Trip): TripResult | null {
  const kpl = kmPerLitre(t.use, t.unit), km = pos(t.distance) * (t.roundTrip ? 2 : 1), price = pos(t.price);
  if (!kpl || !km || !price) return null;
  const litres = km / kpl, fuel = Math.round(litres * price), toll = pos(t.toll) * (t.roundTrip ? 2 : 1), other = pos(t.other);
  const total = fuel + toll + other;
  return { km, litres, fuel, toll, other, total, perPerson: Math.ceil(total / Math.max(1, Math.floor(pos(t.people)))), perKm: price / kpl };
}
