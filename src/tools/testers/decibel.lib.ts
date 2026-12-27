/** Sound level from microphone samples. Pure; the island feeds it. */

/** Response of the ear at a frequency, IEC 61672 A curve, in dB. */
export function aWeight(f: number): number {
  const q = f * f;
  const r = (12194 ** 2 * q * q) / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2));
  return 20 * Math.log10(r) + 2;
}

/** How many dB the A curve changes the total of a spectrum given in dB per bin. */
export function weightingGain(bins: Float32Array, sampleRate: number): number {
  const width = sampleRate / 2 / bins.length;
  let plain = 0, weighted = 0;
  for (let i = 1; i < bins.length; i++) {
    const p = 10 ** (bins[i] / 10);
    if (!p) continue;
    plain += p;
    weighted += p * 10 ** (aWeight(i * width) / 10);
  }
  return plain && weighted ? 10 * Math.log10(weighted / plain) : 0;
}

/**
 * dB SPL = dBFS + offset. Real microphones differ by 10 dB and more. The start
 * value is what Android asks of phone makers for the voice microphone: 90 dB SPL
 * at 1 kHz gives an RMS of 2500 in 16-bit samples, which is −22.35 dBFS.
 */
export const DEFAULT_OFFSET = 112.35;

/** Fast time weighting of sound level meters. */
const FAST = 0.125;

export class Meter {
  private fast: number | null = null;
  private energy = 0;
  seconds = 0;
  min: number | null = null;
  max: number | null = null;

  /** One reading in dB that lasted `dt` seconds. */
  add(db: number, dt: number): void {
    if (!Number.isFinite(db) || !(dt > 0)) return;
    const p = 10 ** (db / 10);
    this.fast = this.fast === null ? p : this.fast + (p - this.fast) * (1 - Math.exp(-dt / FAST));
    this.energy += p * dt;
    this.seconds += dt;
    const now = this.now!;
    this.min = this.min === null ? now : Math.min(this.min, now);
    this.max = this.max === null ? now : Math.max(this.max, now);
  }
  get now(): number | null { return this.fast === null ? null : 10 * Math.log10(this.fast); }
  /** Energy average, called Leq. */
  get average(): number | null { return this.seconds ? 10 * Math.log10(this.energy / this.seconds) : null; }
}

/** Hours a day NIOSH recommends at most, or null below 85 dBA. */
export const safeHours = (dba: number): number | null => (dba < 85 ? null : 8 / 2 ** ((dba - 85) / 3));

export const zone = (db: number): 'quiet' | 'normal' | 'loud' | 'harmful' => (db < 50 ? 'quiet' : db < 70 ? 'normal' : db < 85 ? 'loud' : 'harmful');
