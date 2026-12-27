import { describe, it, expect } from 'vitest';
import { clampSemitones, clampTempo, ffmpegSpeedPitchArgs, pitchText, speedPitchName } from './audio-speed-pitch.lib';

it('keeps the settings in range and never NaN', () => {
  expect(clampSemitones(20)).toBe(12); expect(clampSemitones(-20)).toBe(-12); expect(clampSemitones(NaN)).toBe(0); expect(clampSemitones(1.26)).toBe(1.3);
  expect(clampTempo(9)).toBe(4); expect(clampTempo(0)).toBe(0.25); expect(clampTempo(NaN)).toBe(1); expect(clampTempo(1.234)).toBe(1.23);
});

describe('ffmpegSpeedPitchArgs', () => {
  const af = (tempo: number, semitones: number) => { const a = ffmpegSpeedPitchArgs({ tempo, semitones }, 'mp3', 192); return a[a.indexOf('-af') + 1]; };
  it('changes only the speed', () => expect(af(1.5, 0)).toBe('aresample=48000,atempo=1.5'));
  it('an octave up reads twice as fast and is stretched back', () => expect(af(1, 12)).toBe('aresample=48000,asetrate=96000,aresample=48000,atempo=0.5'));
  it('both together', () => expect(af(2, 12)).toBe('aresample=48000,asetrate=96000,aresample=48000,atempo=1'));
});

it('says what was done in the file name', () => {
  expect(speedPitchName('lagu.mp3', { tempo: 0.75, semitones: -2 }, 'mp3')).toBe('lagu-0.75x-2st.mp3');
  expect(speedPitchName('lagu.mp3', { tempo: 1, semitones: 3 }, 'wav')).toBe('lagu+3st.wav');
  expect(speedPitchName('', { tempo: 2, semitones: 0 }, 'm4a')).toBe('audio-2x.m4a');
});

it('pitchText signs the semitones the way the language writes numbers', () => {
  expect(pitchText(0, 'en')).toBe('0'); expect(pitchText(2.5, 'en')).toBe('+2.5'); expect(pitchText(-2.5, 'id')).toBe('−2,5');
});
