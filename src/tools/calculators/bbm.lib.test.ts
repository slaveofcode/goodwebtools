import { describe, it, expect } from 'vitest';
import { tripCost, kmPerLitre } from './bbm.lib';

const base = { distance: 150, roundTrip: false, use: 12, unit: 'kmpl' as const, price: 10_000, toll: 0, other: 0, people: 1 };

describe('fuel cost', () => {
  it('150 km at 12 km/l is 12.5 litres', () => {
    expect(tripCost(base)).toMatchObject({ km: 150, litres: 12.5, fuel: 125_000, total: 125_000, perPerson: 125_000 });
  });
  it('8 l/100 km is 12.5 km/l', () => {
    expect(kmPerLitre(8, 'l100')).toBe(12.5);
    expect(tripCost({ ...base, distance: 100, use: 8, unit: 'l100' })?.litres).toBe(8);
  });
  it('a round trip doubles the distance and the toll, not parking', () => {
    expect(tripCost({ ...base, roundTrip: true, toll: 50_000, other: 20_000 })).toMatchObject({ km: 300, fuel: 250_000, toll: 100_000, total: 370_000 });
  });
  it('splits the cost, rounded up so nothing is missing', () => {
    expect(tripCost({ ...base, distance: 120, people: 3 })?.perPerson).toBe(33_334);
  });
  it('gives the cost per km', () => {
    expect(tripCost({ ...base, distance: 120 })?.perKm).toBeCloseTo(833.333, 2);
  });
  it('returns null without distance, consumption or price', () => {
    for (const bad of [{ distance: 0 }, { use: 0 }, { price: 0 }, { use: NaN }, { distance: -5 }]) expect(tripCost({ ...base, ...bad })).toBeNull();
    expect(tripCost({ ...base, people: 0 })?.perPerson).toBe(125_000);
  });
});
