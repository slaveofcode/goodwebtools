// Change the speed of a sound without its pitch (WSOLA: overlapping windows,
// each placed where it lines up best with the one before), change both together
// (a windowed-sinc resampler), or combine the two to move pitch and speed
// independently. All streaming: feed chunks, collect chunks, then flush.

/** Planar audio: one Float32Array per channel. */
export type Planes = Float32Array[];

export interface PcmProcessor {
  push(chunk: Planes): Planes;
  /** What is left once the input has ended. */
  flush(): Planes;
}

export const semitonesToRatio = (semitones: number) => 2 ** (semitones / 12);

const emptyPlanes = (channels: number): Planes => Array.from({ length: channels }, () => new Float32Array(0));

/** A sample queue addressed by absolute position, so old samples can be dropped. */
class Fifo {
  private bufs: Float32Array[];
  /** Absolute position of the first sample kept. */
  start = 0;
  /** Absolute position one past the last sample. */
  end = 0;
  constructor(channels: number) { this.bufs = Array.from({ length: channels }, () => new Float32Array(16_384)); }

  push(chunk: Planes, length = chunk[0]?.length ?? 0): void {
    const have = this.end - this.start;
    if (have + length > this.bufs[0].length) {
      const size = Math.max(this.bufs[0].length * 2, have + length);
      this.bufs = this.bufs.map(b => { const n = new Float32Array(size); n.set(b.subarray(0, have)); return n; });
    }
    this.bufs.forEach((b, c) => { if (chunk[c]) b.set(chunk[c].subarray(0, length), have); else b.fill(0, have, have + length); });
    this.end += length;
  }
  pushSilence(length: number): void { this.push([], length); }
  /** Forget everything before `pos`. */
  drop(pos: number): void {
    const n = Math.min(pos, this.end) - this.start;
    if (n < 8192) return; // moving memory for a few samples isn't worth it
    this.bufs.forEach(b => b.copyWithin(0, n, this.end - this.start));
    this.start += n;
  }
  /** Channel `c` from `pos` on (valid until the next push/drop). */
  view(c: number, pos: number, length: number): Float32Array { return this.bufs[c].subarray(pos - this.start, pos - this.start + length); }
}

const HOP_SEC = 0.024;
const SEARCH_SEC = 0.012;
/** The search compares every 4th sample first, then refines around the winner. */
const COARSE = 4;

/** Plays a sound `tempo` times faster (or slower) at the same pitch. */
export class TimeStretch implements PcmProcessor {
  private readonly hop: number;
  private readonly search: number;
  private readonly fade: Float32Array;
  private readonly input: Fifo;
  /** Mono mix used to line windows up. */
  private readonly mono: Fifo;
  private frame = 0;
  private prev = 0;
  private emitted = 0;

  constructor(rate: number, private readonly channels: number, private readonly tempo: number) {
    this.hop = Math.max(32, Math.round(rate * HOP_SEC));
    this.search = Math.max(8, Math.round(rate * SEARCH_SEC));
    this.fade = Float32Array.from({ length: this.hop }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / this.hop));
    this.input = new Fifo(channels);
    this.mono = new Fifo(1);
  }

  private add(chunk: Planes): void {
    const n = chunk[0]?.length ?? 0;
    if (!n) return;
    this.input.push(chunk);
    if (this.channels === 1) { this.mono.push(chunk); return; }
    const m = new Float32Array(n);
    for (const c of chunk) for (let i = 0; i < n; i++) m[i] += c[i];
    this.mono.push([m]);
  }

  /** Where the next window starts: near `nominal`, where it best continues the previous one. */
  private place(nominal: number): number {
    const { hop, search } = this;
    const target = this.prev + hop;
    const lo = Math.max(this.mono.start, nominal - search);
    const hi = nominal + search;
    if (target >= lo && target <= hi && Math.abs(target - nominal) <= 1) return target; // 1×: carry straight on
    const tpl = this.mono.view(0, target, hop);
    const area = this.mono.view(0, lo, hi - lo + hop);
    const score = (off: number, step: number) => {
      let dot = 0, energy = 1e-9;
      for (let i = 0; i < hop; i += step) { const v = area[off + i]; dot += v * tpl[i]; energy += v * v; }
      return dot / Math.sqrt(energy);
    };
    let best = nominal - lo, bestScore = score(best, COARSE);
    for (let off = 0; off <= hi - lo; off += COARSE) {
      const s = score(off, COARSE);
      if (s > bestScore + 1e-9) { bestScore = s; best = off; }
    }
    const around = best;
    bestScore = -Infinity;
    for (let off = Math.max(0, around - COARSE + 1); off <= Math.min(hi - lo, around + COARSE - 1); off++) {
      const s = score(off, 1);
      if (s > bestScore) { bestScore = s; best = off; }
    }
    return lo + best;
  }

  private produce(limit: number): Planes {
    const { hop, search, channels } = this;
    const blocks: Planes[] = [];
    let made = 0;
    while (this.emitted + made < limit) {
      const nominal = Math.round(this.frame * hop * this.tempo);
      if (Math.max(nominal + search, this.prev + hop) + 2 * hop > this.input.end) break;
      // Never get ahead of what the input so far amounts to.
      if (limit === Infinity && this.emitted + made + hop > this.input.end / this.tempo) break;
      const at = this.frame === 0 ? 0 : this.place(nominal);
      const n = Math.min(hop, limit - this.emitted - made);
      const block = Array.from({ length: channels }, (_, c) => {
        const cur = this.input.view(c, at, n);
        if (this.frame === 0) return cur.slice();
        const old = this.input.view(c, this.prev + hop, n);
        const out = new Float32Array(n);
        for (let i = 0; i < n; i++) out[i] = old[i] + (cur[i] - old[i]) * this.fade[i];
        return out;
      });
      blocks.push(block);
      made += n;
      this.prev = at;
      this.frame++;
      const keep = Math.min(at + hop, Math.round(this.frame * hop * this.tempo) - search);
      this.input.drop(keep);
      this.mono.drop(keep);
    }
    this.emitted += made;
    return joinPlanes(blocks, channels, made);
  }

  push(chunk: Planes): Planes {
    this.add(chunk);
    return this.produce(Infinity);
  }

  flush(): Planes {
    const total = Math.round(this.input.end / this.tempo);
    if (total <= this.emitted) return emptyPlanes(this.channels);
    // Silence after the end lets the last windows be placed.
    const pad = Math.ceil(4 * this.hop + 2 * this.search + this.hop * this.tempo);
    this.input.pushSilence(pad);
    this.mono.pushSilence(pad);
    return this.produce(total);
  }
}

export function joinPlanes(blocks: Planes[], channels: number, length: number): Planes {
  if (blocks.length === 1) return blocks[0];
  return Array.from({ length: channels }, (_, c) => {
    const out = new Float32Array(length);
    let at = 0;
    for (const b of blocks) { out.set(b[c], at); at += b[c].length; }
    return out;
  });
}

const LOBES = 12;
const TABLE = 256;

/** Reads a sound at `ratio` times its speed: pitch and length change together, like a tape. */
export class Resampler implements PcmProcessor {
  private readonly input: Fifo;
  private readonly half: number;
  private readonly kernel: Float32Array;
  private total = 0;
  private out = 0;

  constructor(private readonly channels: number, private readonly ratio: number) {
    // Speeding up folds high notes back down unless they are filtered first.
    const cutoff = Math.min(1, 1 / ratio) * 0.94;
    this.half = Math.ceil(LOBES / cutoff);
    const n = this.half * TABLE;
    this.kernel = new Float32Array(n + 2);
    for (let i = 0; i <= n; i++) {
      const x = i / TABLE;
      const s = Math.PI * x * cutoff;
      const w = 0.42 + 0.5 * Math.cos((Math.PI * x) / this.half) + 0.08 * Math.cos((2 * Math.PI * x) / this.half);
      this.kernel[i] = cutoff * (i === 0 ? 1 : Math.sin(s) / s) * w;
    }
    this.input = new Fifo(channels);
    this.input.pushSilence(this.half);
  }

  private produce(limit: number): Planes {
    const { half, kernel, ratio } = this;
    // Position `pos` of the sound sits at `pos + half` in the padded queue.
    const last = Math.min(limit, Math.floor((this.input.end - 2 * half - 1) / ratio) + 1);
    const n = Math.max(0, last - this.out);
    const res = Array.from({ length: this.channels }, () => new Float32Array(n));
    for (let k = 0; k < n; k++) {
      const pos = (this.out + k) * ratio + half;
      const base = Math.floor(pos);
      const from = base - half + 1;
      const len = 2 * half;
      for (let c = 0; c < this.channels; c++) {
        const v = this.input.view(c, from, len);
        let sum = 0;
        for (let i = 0; i < len; i++) {
          const d = Math.abs(from + i - pos) * TABLE;
          const j = d | 0;
          if (j >= half * TABLE) continue;
          sum += v[i] * (kernel[j] + (kernel[j + 1] - kernel[j]) * (d - j));
        }
        res[c][k] = sum;
      }
    }
    this.out += n;
    this.input.drop(Math.floor(this.out * ratio) - 1);
    return res;
  }

  push(chunk: Planes): Planes {
    this.total += chunk[0]?.length ?? 0;
    this.input.push(chunk);
    return this.produce(Infinity);
  }

  flush(): Planes {
    const total = Math.round(this.total / this.ratio);
    this.input.pushSilence(2 * this.half + Math.ceil(this.ratio) + 2);
    return this.produce(total);
  }
}

/** Speed (`tempo`) and pitch (`semitones`) set independently. */
export class TempoPitch implements PcmProcessor {
  private readonly stretch: TimeStretch | null;
  private readonly resample: Resampler | null;
  constructor(rate: number, private readonly channels: number, tempo: number, semitones: number) {
    const ratio = semitonesToRatio(semitones);
    const stretch = tempo / ratio;
    this.stretch = Math.abs(stretch - 1) > 1e-6 ? new TimeStretch(rate, channels, stretch) : null;
    this.resample = Math.abs(ratio - 1) > 1e-6 ? new Resampler(channels, ratio) : null;
  }
  push(chunk: Planes): Planes {
    const s = this.stretch ? this.stretch.push(chunk) : chunk;
    return this.resample ? this.resample.push(s) : s;
  }
  flush(): Planes {
    const s = this.stretch ? this.stretch.flush() : emptyPlanes(this.channels);
    if (!this.resample) return s;
    const a = this.resample.push(s), b = this.resample.flush();
    return joinPlanes([a, b], this.channels, a[0].length + b[0].length);
  }
}
