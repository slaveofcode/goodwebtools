// Online Piano: the keys, the synth (same code live and when saving a file)
// and the recording.

/** The 88 keys of a piano: A0 to C8. */
export const LOW = 21;
export const HIGH = 108;
export type Naming = 'letters' | 'solfege';
export type Sound = 'piano' | 'electric' | 'organ';
export interface Note { midi: number; at: number; dur: number }
export interface PianoKey { midi: number; black: boolean; /** % of the keyboard's width */ left: number; width: number }

const LETTERS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const SOLFEGE = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];

export const midiHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
export const isBlack = (midi: number) => LETTERS[midi % 12].length > 1;
export const noteName = (midi: number, naming: Naming) => (naming === 'letters' ? `${LETTERS[midi % 12]}${Math.floor(midi / 12) - 1}` : SOLFEGE[midi % 12]);
/** The C that starts octave `octave` (C4 = middle C = 60). */
const cOf = (octave: number) => 12 * (octave + 1);

/** Keep `octaves` whole octaves plus the closing C inside the 88 keys. */
export const clampBase = (base: number, octaves: number) => Math.min(8 - octaves, Math.max(1, Math.round(base)));

export function keyboardKeys(base: number, octaves: number): PianoKey[] {
  const first = cOf(clampBase(base, octaves)), whites = octaves * 7 + 1, w = 100 / whites;
  const out: PianoKey[] = [];
  let n = 0;
  for (let midi = first; midi <= first + octaves * 12; midi++) {
    if (isBlack(midi)) out.push({ midi, black: true, left: n * w - w * 0.3, width: w * 0.6 });
    else { out.push({ midi, black: false, left: n * w, width: w }); n++; }
  }
  return out;
}

/** Physical keys (so any keyboard layout works) → semitones above the first C. */
export const KEY_MAP: Record<string, number> = Object.fromEntries([
  ...['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM'].map((c, i) => [c, i] as const),
  ...['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9', 'KeyO', 'Digit0', 'KeyP'].map((c, i) => [c, i + 12] as const),
]);
export function keyMidi(code: string, base: number): number | null {
  const s = KEY_MAP[code];
  if (s === undefined) return null;
  const midi = cOf(base) + s;
  return midi <= HIGH ? midi : null;
}
export const keyLabel = (semitone: number) => Object.keys(KEY_MAP).find(c => KEY_MAP[c] === semitone)?.replace(/^(Key|Digit)/, '') ?? '';

/** Collects what is played; times in seconds on any clock. */
export class NoteLog {
  private notes: Note[] = [];
  private open = new Map<number, number>();
  on(midi: number, t: number): void { this.off(midi, t); this.open.set(midi, t); }
  off(midi: number, t: number): void {
    const at = this.open.get(midi);
    if (at === undefined) return;
    this.open.delete(midi);
    this.notes.push({ midi, at, dur: Math.max(0.02, t - at) });
  }
  finish(t: number): Note[] {
    for (const midi of [...this.open.keys()]) this.off(midi, t);
    const start = Math.min(...this.notes.map(n => n.at));
    return this.notes.map(n => ({ ...n, at: n.at - start })).sort((a, b) => a.at - b.at || a.midi - b.midi);
  }
}
export const songSeconds = (notes: Note[]) => notes.reduce((m, n) => Math.max(m, n.at + n.dur), 0);

// ── Synth ───────────────────────────────────────────────────────────────────

/** Strength of each harmonic. */
const HARMONICS: Record<Sound, number[]> = {
  piano: [1, 0.55, 0.32, 0.22, 0.13, 0.09, 0.05, 0.04, 0.025, 0.015],
  electric: [1, 0.12, 0.05, 0.22, 0.02, 0.02, 0.05],
  organ: [0.8, 0.8, 0.5, 0.5, 0, 0.3, 0, 0.35],
};
const waves = new WeakMap<BaseAudioContext, Partial<Record<Sound, PeriodicWave>>>();
function waveOf(ctx: BaseAudioContext, sound: Sound): PeriodicWave {
  const made = waves.get(ctx) ?? {};
  waves.set(ctx, made);
  return (made[sound] ??= ctx.createPeriodicWave(new Float32Array(HARMONICS[sound].length + 1), Float32Array.from([0, ...HARMONICS[sound]])));
}

export interface Voice { release: (when: number) => void }

/** Start one note. It rings (and slowly fades) until released. */
export function playNote(ctx: BaseAudioContext, out: AudioNode, midi: number, sound: Sound, when: number, onEnded?: () => void): Voice {
  const hz = midiHz(midi);
  const amp = ctx.createGain(), tone = ctx.createBiquadFilter();
  tone.type = 'lowpass'; tone.Q.value = 0.3;
  const level = sound === 'organ' ? 0.16 : 0.32;
  // Low strings ring for long, high ones die away quickly, as on a real piano.
  const fade = sound === 'organ' ? 0 : Math.max(0.25, 3.2 * 2 ** ((48 - midi) / 18));
  amp.gain.setValueAtTime(0, when);
  amp.gain.linearRampToValueAtTime(level, when + (sound === 'organ' ? 0.02 : 0.004));
  const bright = Math.min(ctx.sampleRate / 2.2, hz * 12 + 1500);
  tone.frequency.setValueAtTime(bright, when);
  if (fade) {
    amp.gain.setTargetAtTime(0, when + 0.006, fade);
    // The bright part of the sound goes first.
    tone.frequency.setTargetAtTime(Math.min(bright, hz * 2.5 + 200), when + 0.01, fade * 0.35);
  }
  const wave = waveOf(ctx, sound);
  // Two strings a hair apart give the piano its movement.
  const strings = (sound === 'organ' ? [0] : [-1.2, 1.2]).map(cents => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.setPeriodicWave(wave); o.frequency.value = hz; o.detune.value = cents;
    g.gain.value = sound === 'organ' ? 1 : 0.5;
    o.connect(g).connect(tone); o.start(when);
    return o;
  });
  tone.connect(amp).connect(out);
  strings[0].onended = () => { amp.disconnect(); onEnded?.(); };
  // Nothing left to hear after this long; let it end by itself.
  if (fade) strings.forEach(o => o.stop(when + fade * 8));
  let done = false;
  return {
    release(at) {
      if (done) return;
      done = true;
      const t = Math.max(at, when + 0.03), damp = sound === 'organ' ? 0.03 : 0.09;
      if (fade) {
        // Where the fade has got to by then: carry on from that level without a click.
        amp.gain.cancelScheduledValues(t);
        amp.gain.setValueAtTime(level * Math.exp(-(t - when - 0.006) / fade), t);
      }
      amp.gain.setTargetAtTime(0, t, damp);
      strings.forEach(o => o.stop(t + damp * 8));
    },
  };
}

/** Holds back big chords. Connect the notes to what this returns. */
export function masterOut(ctx: BaseAudioContext): AudioNode {
  const c = ctx.createDynamicsCompressor();
  c.threshold.value = -14; c.ratio.value = 6; c.attack.value = 0.003; c.release.value = 0.2;
  c.connect(ctx.destination);
  return c;
}

/** Render a recording to a mono wave. */
export async function renderSong(notes: Note[], sound: Sound, rate = 44_100): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, Math.ceil((songSeconds(notes) + 0.8) * rate), rate);
  const out = masterOut(ctx);
  for (const n of notes) playNote(ctx, out, n.midi, sound, n.at).release(n.at + n.dur);
  const x = (await ctx.startRendering()).getChannelData(0);
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (peak > 0.98) for (let i = 0; i < x.length; i++) x[i] *= 0.98 / peak;
  return x;
}
