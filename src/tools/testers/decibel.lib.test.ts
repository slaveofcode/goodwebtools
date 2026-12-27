import { describe, it, expect } from 'vitest';
import { aWeight, weightingGain, DEFAULT_OFFSET, Meter, safeHours, zone } from './decibel.lib';

describe('A-weighting', () => {
  it('matches the table of IEC 61672', () => {
    // Nominal values from the standard, ±0.1 dB rounding.
    for (const [f, db] of [[31.5, -39.4], [63, -26.2], [125, -16.1], [250, -8.6], [500, -3.2], [1000, 0], [2000, 1.2], [4000, 1.0], [8000, -1.1], [16000, -6.6]]) expect(Math.abs(aWeight(f) - db), String(f)).toBeLessThan(0.15);
    expect(aWeight(0)).toBe(-Infinity);
  });
  it('changes the level of a spectrum by the weight of its tones', () => {
    const bins = new Float32Array(1024).fill(-Infinity), rate = 48000; // 23.4 Hz per bin
    bins[43] = -20; // 1008 Hz
    expect(weightingGain(bins, rate)).toBeCloseTo(0, 1);
    bins.fill(-Infinity); bins[5] = -20; // 117 Hz
    expect(weightingGain(bins, rate)).toBeCloseTo(aWeight(117.1875), 1);
    expect(weightingGain(new Float32Array(4).fill(-Infinity), rate)).toBe(0);
  });
});

describe('Meter', () => {
  it('average is by energy, so the loud part counts most', () => {
    const m = new Meter();
    m.add(60, 0.5); m.add(80, 0.5);
    expect(m.average).toBeCloseTo(77.03, 2); // 10·log10((10⁶ + 10⁸) / 2)
    expect(m.seconds).toBe(1);
  });
  it('fast reading follows a jump within about a second, min and max follow the reading', () => {
    const m = new Meter();
    for (let i = 0; i < 20; i++) m.add(50, 0.05);
    expect(m.now).toBeCloseTo(50, 5);
    for (let i = 0; i < 20; i++) m.add(80, 0.05);
    expect(m.now).toBeGreaterThan(79.9);
    expect(m.min).toBeCloseTo(50, 5);
    expect(m.max).toBeCloseTo(m.now!, 5);
  });
  it('ignores silence from a muted microphone', () => {
    const m = new Meter();
    m.add(-Infinity, 1);
    expect(m.now).toBeNull();
    expect(m.average).toBeNull();
  });
});

describe('levels', () => {
  it('the start value puts the Android reference tone at 90 dB', () => {
    expect(20 * Math.log10(2500 / 32768) + DEFAULT_OFFSET).toBeCloseTo(90, 1);
  });
  it('NIOSH: 85 dBA for 8 hours, half the time for every 3 dB', () => {
    expect(safeHours(85)).toBe(8);
    expect(safeHours(88)).toBe(4);
    expect(safeHours(100)).toBe(0.25);
    expect(safeHours(84.9)).toBeNull();
  });
  it('zones', () => {
    expect([20, 49.9, 50, 69.9, 70, 84.9, 85, 110].map(zone)).toEqual(['quiet', 'quiet', 'normal', 'normal', 'loud', 'loud', 'harmful', 'harmful']);
  });
});
