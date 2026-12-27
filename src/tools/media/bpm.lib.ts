// BPM Finder: note onsets from the change in the spectrum, then the beat that
// best explains how those onsets repeat (autocorrelation over many beats).

export const BPM_LOW = 50;
export const BPM_HIGH = 220;
const N = 512;
const HOP = 64;

export interface BpmResult { bpm: number; /** 0–1: how regular the beat is. */ confidence: number }

/** In-place radix-2 FFT of `re` + i·`im`. */
function fft(re: Float32Array, im: Float32Array, cos: Float32Array, sin: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const a = re[i]; re[i] = re[j]; re[j] = a; const b = im[i]; im[i] = im[j]; im[j] = b; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = n / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const c = cos[k * step], s = sin[k * step], q = i + k + half, p = i + k;
        const tr = re[q] * c + im[q] * s, ti = im[q] * c - re[q] * s;
        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
      }
    }
  }
}

/** How strongly something new starts at each moment (one value every HOP samples). */
function onsets(x: Float32Array, gain: number): Float32Array {
  const frames = Math.max(0, Math.floor((x.length - N) / HOP) + 1);
  const out = new Float32Array(frames);
  const cos = Float32Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N));
  const sin = Float32Array.from({ length: N / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / N));
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const re = new Float32Array(N), im = new Float32Array(N);
  let prev = new Float32Array(N / 2), cur = new Float32Array(N / 2);
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < N; i++) { re[i] = gain * x[f * HOP + i] * win[i]; im[i] = 0; }
    fft(re, im, cos, sin);
    let sum = 0;
    for (let b = 1; b < N / 2; b++) {
      // Compressed magnitudes, so quiet hi-hats count beside a loud kick.
      cur[b] = Math.log1p(10 * Math.hypot(re[b], im[b]));
      const d = cur[b] - prev[b];
      if (d > 0) sum += d;
    }
    out[f] = f ? sum : 0;
    [prev, cur] = [cur, prev];
  }
  return out;
}

/** Take away the local average, so only what stands out remains. */
function flatten(x: Float32Array, radius: number): Float32Array {
  const out = new Float32Array(x.length);
  let sum = 0, n = 0;
  for (let i = 0; i < Math.min(radius, x.length); i++) { sum += x[i]; n++; }
  for (let i = 0; i < x.length; i++) {
    if (i + radius < x.length) { sum += x[i + radius]; n++; }
    if (i - radius - 1 >= 0) { sum -= x[i - radius - 1]; n--; }
    out[i] = Math.max(0, x[i] - (1.15 * sum) / n);
  }
  return out;
}

/** The tempo of a mono sound, or null when there is no regular beat. */
export function detectBpm(x: Float32Array, rate: number): BpmResult | null {
  if (x.length < rate * 3) return null;
  let energy = 0;
  for (let i = 0; i < x.length; i += 7) energy += x[i] * x[i];
  const rms = Math.sqrt((energy * 7) / x.length);
  if (rms < 1e-4) return null;
  const fps = rate / HOP;
  const raw = flatten(onsets(x, 0.1 / rms), Math.round(fps / 2));
  // A held note changes by next to nothing; its rounding ripples are not a beat.
  if (Math.sqrt(raw.reduce((s, v) => s + v * v, 0) / raw.length) < 0.5) return null;
  // A little smoothing: beats played by people are not exactly on the grid.
  const env = raw.map((v, i) => 0.5 * v + 0.25 * (raw[i - 1] ?? 0) + 0.25 * (raw[i + 1] ?? 0));
  const mean = env.reduce((a, b) => a + b, 0) / env.length;
  for (let i = 0; i < env.length; i++) env[i] -= mean;
  const maxLag = Math.min(env.length - 1, Math.floor(env.length * 0.6), Math.round(fps * 20));
  const ac = new Float32Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) {
    let s = 0;
    const n = env.length - lag;
    for (let i = 0; i < n; i++) s += env[i] * env[i + lag];
    ac[lag] = s / n;
  }
  if (!(ac[0] > 1e-9)) return null;
  const at = (lag: number) => { const i = Math.floor(lag); return i + 1 > maxLag ? 0 : ac[i] + (ac[i + 1] - ac[i]) * (lag - i); };
  /**
   * Average agreement at whole beats. Agreement halfway or a third of the way
   * between them counts against: it means the real beat is faster.
   */
  const fit = (bpm: number, beats: number) => {
    const p = (60 * fps) / bpm, m = Math.max(1, Math.min(beats, Math.floor((maxLag - 1) / p)));
    let on = 0, half = 0, third = 0;
    for (let k = 1; k <= m; k++) { on += at(k * p); half += Math.max(0, at((k - 0.5) * p)); third += Math.max(0, Math.min(at((k - 1 / 3) * p), at((k - 2 / 3) * p))); }
    // Off-beat hi-hats agree a little too, so only near-equal ones count.
    return (on - 1.2 * Math.max(0, half - 0.8 * on) - 0.3 * third) / m / ac[0];
  };
  let best = 0, bestScore = -Infinity;
  for (let bpm = BPM_LOW; bpm <= BPM_HIGH; bpm += 0.25) {
    const oct = Math.log2(bpm / 120);
    const s = fit(bpm, 8) * Math.exp(-0.5 * oct * oct);
    if (s > bestScore) { bestScore = s; best = bpm; }
  }
  const confidence = Math.min(1, Math.max(0, fit(best, 8)));
  if (confidence < 0.12) return null;
  // Many beats apart, a small error in tempo adds up: that gives the decimals.
  for (const [span, step, beats] of [[0.6, 0.05, 16], [0.15, 0.01, 60]]) {
    const mid = best;
    bestScore = -Infinity;
    for (let bpm = mid - span; bpm <= mid + span; bpm += step) { const s = fit(bpm, beats); if (s > bestScore) { bestScore = s; best = bpm; } }
  }
  return { bpm: Math.round(best * 10) / 10, confidence };
}

/** Tempo of taps (ms): a straight line through all of them, so one late tap hardly matters. */
export function tapBpm(times: number[]): number | null {
  const n = times.length;
  if (n < 2) return null;
  const mi = (n - 1) / 2, mt = times.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  times.forEach((t, i) => { num += (i - mi) * (t - mt); den += (i - mi) ** 2; });
  const gap = num / den;
  return gap > 0 ? 60_000 / gap : null;
}

export function tempoName(bpm: number): string {
  const steps: [number, string][] = [[60, 'Largo'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [156, 'Allegro'], [176, 'Vivace'], [200, 'Presto']];
  return steps.find(([max]) => bpm < max)?.[1] ?? 'Prestissimo';
}

// ── Browser side ────────────────────────────────────────────────────────────

const WANT_SEC = 120;
const MONO_RATE = 11_025;

/** Mono at about 11 kHz by averaging neighbours. */
class Shrink {
  readonly rate: number;
  private readonly k: number;
  private sum = 0; private n = 0;
  readonly out: number[] = [];
  constructor(rate: number) { this.k = Math.max(1, Math.round(rate / MONO_RATE)); this.rate = rate / this.k; }
  push(planes: Float32Array[]): void {
    for (let i = 0; i < planes[0].length; i++) {
      let v = 0;
      for (const p of planes) v += p[i];
      this.sum += v / planes.length;
      if (++this.n === this.k) { this.out.push(this.sum / this.k); this.sum = 0; this.n = 0; }
    }
  }
}

/** Up to two minutes from the middle of a file, as low-rate mono. */
export async function decodeForBpm(file: Blob, signal?: AbortSignal): Promise<{ samples: Float32Array; rate: number }> {
  try {
    const { loadMediabunny } = await import('@/services/media/mediabunny.service');
    const { samplePlanes } = await import('./audio-fx.lib');
    const mb = await loadMediabunny();
    const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
    try {
      const track = await input.getPrimaryAudioTrack();
      if (!track || !(await track.canDecode())) throw new Error('mb-cannot-decode');
      const from = Math.max(0, ((await track.computeDuration()) - WANT_SEC) / 2);
      let shrink: Shrink | null = null;
      for await (const s of new mb.AudioSampleSink(track).samples(from, from + WANT_SEC)) {
        if (signal?.aborted) { s.close(); throw new DOMException('Cancelled', 'AbortError'); }
        (shrink ??= new Shrink(s.sampleRate)).push(samplePlanes(s));
        s.close();
      }
      if (!shrink) throw new Error('empty');
      return { samples: Float32Array.from(shrink.out), rate: shrink.rate };
    } finally { input.dispose?.(); }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    // No WebCodecs, or a format it can't open: the browser's own decoder.
    const ctx = new OfflineAudioContext(1, 1, 44_100);
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    const from = Math.floor(Math.max(0, (buf.duration - WANT_SEC) / 2) * buf.sampleRate);
    const shrink = new Shrink(buf.sampleRate);
    shrink.push(Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c).subarray(from, from + WANT_SEC * buf.sampleRate)));
    return { samples: Float32Array.from(shrink.out), rate: shrink.rate };
  }
}
