/**
 * Body fat from tape measurements, and several ideas of "ideal weight". Pure;
 * centimetres and kilograms.
 */
import type { Sex } from './tdee.lib';

export interface Tape { sex: Sex; height: number; neck: number; waist: number; hip: number }

/**
 * US Navy method (Hodgdon & Beckett, Naval Health Research Center 1984), metric
 * form. Null when the measurements cannot belong together.
 */
export function navyBodyFat({ sex, height, neck, waist, hip }: Tape): number | null {
  const girth = sex === 'male' ? waist - neck : waist + hip - neck;
  if (!(height > 0 && neck > 0 && waist > 0 && girth > 0) || (sex === 'female' && !(hip > 0))) return null;
  const density = sex === 'male'
    ? 1.0324 - 0.19077 * Math.log10(girth) + 0.15456 * Math.log10(height)
    : 1.29579 - 0.35004 * Math.log10(girth) + 0.221 * Math.log10(height);
  const fat = 495 / density - 450;
  return fat >= 1 && fat <= 70 ? fat : null;
}

export type FatCategory = 'essential' | 'athlete' | 'fitness' | 'average' | 'high';
export const FAT_CATEGORIES: FatCategory[] = ['essential', 'athlete', 'fitness', 'average', 'high'];

/** Lower limits of the American Council on Exercise bands, in the order above. */
export const FAT_LIMITS: Record<Sex, number[]> = { male: [2, 6, 14, 18, 25], female: [10, 14, 21, 25, 32] };

export function fatCategory(sex: Sex, percent: number): FatCategory {
  const passed = FAT_LIMITS[sex].filter(min => percent >= min).length;
  return FAT_CATEGORIES[Math.max(0, passed - 1)];
}

export interface IdealWeights { broca: number; devine: number | null; robinson: number | null }

const FIVE_FEET = 152.4;

/** Broca (−10% men, −15% women), Devine 1974 and Robinson 1983. The last two start at 5 feet. */
export function idealWeights(sex: Sex, cm: number): IdealWeights {
  const inches = (cm - FIVE_FEET) / 2.54;
  const male = sex === 'male';
  return {
    broca: Math.max(0, cm - 100) * (male ? 0.9 : 0.85),
    devine: inches >= 0 ? (male ? 50 : 45.5) + 2.3 * inches : null,
    robinson: inches >= 0 ? (male ? 52 : 49) + (male ? 1.9 : 1.7) * inches : null,
  };
}

/** Healthy BMI by three sets of cut-offs. */
export const BMI_LIMITS = {
  who: [18.5, 24.9],
  /** Permenkes 41/2014. */
  kemenkes: [18.5, 25],
  /** WHO Asia-Pacific, used in KMK HK.01.07/MENKES/2015/2023. */
  asia: [18.5, 22.9],
} as const;

export type BmiSet = keyof typeof BMI_LIMITS;

export function bmiRanges(cm: number): Record<BmiSet, { min: number; max: number }> {
  const sq = (cm / 100) ** 2;
  const range = (k: BmiSet) => ({ min: BMI_LIMITS[k][0] * sq, max: BMI_LIMITS[k][1] * sq });
  return { who: range('who'), kemenkes: range('kemenkes'), asia: range('asia') };
}

export type BmiBand = 'thin' | 'normal' | 'over' | 'obese';
/** Highest BMI of "normal" and of "overweight". */
export const WHO_BANDS: [number, number] = [24.9, 29.9];
export const KEMENKES_2014: [number, number] = [25, 27];
export const ASIA_PACIFIC: [number, number] = [22.9, 24.9];

export function bmiBand(bmi: number, [normal, over]: [number, number]): BmiBand {
  const b = Math.round(bmi * 10) / 10;
  return b < 18.5 ? 'thin' : b <= normal ? 'normal' : b <= over ? 'over' : 'obese';
}

/** NICE NG246: under 0.4 low, up to 0.49 healthy, 0.5 to 0.59 raised, 0.6 and up high. */
export function waistHeight(waist: number, height: number): { ratio: number; level: 'low' | 'healthy' | 'raised' | 'high' } {
  const ratio = Math.floor((waist / height) * 100 + 1e-9) / 100;
  return { ratio, level: ratio < 0.4 ? 'low' : ratio < 0.5 ? 'healthy' : ratio < 0.6 ? 'raised' : 'high' };
}

export const WAIST_LIMIT: Record<Sex, number> = { male: 90, female: 80 };
export const waistOverLimit = (sex: Sex, waist: number): boolean => waist > WAIST_LIMIT[sex];
