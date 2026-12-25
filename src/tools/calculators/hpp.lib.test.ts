import { describe, it, expect } from 'vitest';
import {
  convert, materialCost, calcHpp, priceFromMarkup, priceFromMargin, roundUp, breakEvenUnits, tierPrice,
  newRecipe, sampleRecipe, parseRecipes, exportRecipes, recipeCsv, unitGroup, type Material,
} from './hpp.lib';

const mat = (o: Partial<Material> = {}): Material => ({ name: 'Flour', price: 14_000, packSize: 1, packUnit: 'kg', amount: 250, unit: 'g', ...o });

describe('units', () => {
  it('converts inside a group and refuses across groups', () => {
    expect(convert(1, 'kg', 'g')).toBe(1000);
    expect(convert(250, 'ml', 'l')).toBe(0.25);
    expect(convert(2, 'dozen', 'pcs')).toBe(24);
    expect(convert(1.5, 'm', 'cm')).toBe(150);
    expect(convert(1, 'kg', 'ml')).toBeNull();
    expect(unitGroup('l')).toBe('volume');
  });
});

describe('materialCost', () => {
  it('charges only the part used', () => {
    expect(materialCost(mat())).toBe(3500);
    expect(materialCost(mat({ price: 30_000, packSize: 30, packUnit: 'pcs', amount: 4, unit: 'pcs' }))).toBe(4000);
    expect(materialCost(mat({ price: 36_000, packSize: 2, packUnit: 'l', amount: 100, unit: 'ml' }))).toBeCloseTo(1800);
  });
  it('is null when the units do not match or the pack size is missing', () => {
    expect(materialCost(mat({ unit: 'ml' }))).toBeNull();
    expect(materialCost(mat({ packSize: 0 }))).toBeNull();
    expect(materialCost(mat({ packSize: 0, price: 0, amount: 0 }))).toBe(0);
  });
});

describe('calcHpp', () => {
  const r = { ...newRecipe(), materials: [mat(), mat({ price: 30_000, packSize: 30, packUnit: 'pcs', amount: 4, unit: 'pcs' })], labour: 10_000, overhead: 2_500, yieldQty: 20, wastePct: 0 };
  it('divides the batch cost by what can be sold', () => {
    expect(calcHpp(r)).toEqual({ materials: 7500, batch: 20_000, sellable: 20, unit: 1000, invalid: [] });
    expect(calcHpp({ ...r, wastePct: 20 }).unit).toBe(1250);
  });
  it('has no unit cost without output, and names the broken materials', () => {
    expect(calcHpp({ ...r, yieldQty: 0 }).unit).toBeNull();
    expect(calcHpp({ ...r, wastePct: 100 }).unit).toBeNull();
    const bad = calcHpp({ ...r, materials: [mat(), mat({ unit: 'pcs' })] });
    expect(bad.invalid).toEqual([1]);
    expect(bad.unit).toBeNull();
  });
});

describe('prices', () => {
  it('markup is on cost, margin is on price', () => {
    expect(priceFromMarkup(10_000, 50)).toBe(15_000);
    expect(priceFromMargin(10_000, 50)).toBe(20_000);
    expect(priceFromMargin(10_000, 100)).toBeNull();
  });
  it('rounds up, and never past an exact multiple', () => {
    expect(roundUp(15_001, 500)).toBe(15_500);
    expect(roundUp(15_500, 500)).toBe(15_500);
    expect(roundUp(1000 * 1.1, 100)).toBe(1100); // 1100.0000000000002
    expect(roundUp(12.2, 0)).toBe(13);
  });
  it('break-even units cover the monthly fixed cost', () => {
    expect(breakEvenUnits(1_000_000, 15_000, 10_000)).toBe(200);
    expect(breakEvenUnits(1_000_001, 15_000, 10_000)).toBe(201);
    expect(breakEvenUnits(1_000_000, 10_000, 10_000)).toBeNull();
    expect(breakEvenUnits(0, 15_000, 10_000)).toBe(0);
  });
  it('wholesale tiers take a discount off the retail price', () => {
    expect(tierPrice(15_000, 10_000, 10)).toEqual({ price: 13_500, profit: 3500, margin: 3500 / 13_500 });
    expect(tierPrice(15_000, 14_000, 10).profit).toBe(-500);
  });
});

describe('saving', () => {
  it('exports and imports recipes with fresh ids', () => {
    const a = sampleRecipe('en');
    const back = parseRecipes(exportRecipes([a]));
    expect(back).toHaveLength(1);
    expect({ ...back![0], id: '' }).toEqual({ ...a, id: '' });
    expect(back![0].id).not.toBe(a.id);
  });
  it('repairs damaged recipes and rejects other files', () => {
    expect(parseRecipes('{"a":1}')).toBeNull();
    expect(parseRecipes('nope')).toBeNull();
    expect(parseRecipes('{"app":"goodwebtools-hpp","recipes":[]}')).toBeNull();
    const [r] = parseRecipes(JSON.stringify({ app: 'goodwebtools-hpp', recipes: [{ name: 5, materials: [{ name: 'x', price: 'y', unit: 'zz' }], yieldQty: -1 }] }))!;
    expect(r.name).toBe('');
    expect(r.materials[0]).toMatchObject({ name: 'x', price: 0, unit: 'g' });
    expect(r.yieldQty).toBe(newRecipe().yieldQty);
  });
  it('writes a CSV that spreadsheets cannot run as a formula', () => {
    const csv = recipeCsv({ ...sampleRecipe('id'), name: 'Kue, "enak"', materials: [mat({ name: '=1+1' })] }, 'id');
    expect(csv).toContain('"Kue, ""enak"""');
    expect(csv).toContain("'=1+1");
    expect(csv).toContain('HPP per unit');
    expect(csv.split('\r\n').length).toBeGreaterThan(5);
  });
});
