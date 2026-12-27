/** Numbers from the calculators' forms: anything that is not a positive finite number counts as 0. */
export const pos = (n: number | undefined | null): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);
export const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, pos(n)));
