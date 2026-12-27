// Drawing on top of a video (subtitles, text, a logo): one `draw` function is
// used for the live preview, for the fast engine (every frame goes through a
// canvas) and for ffmpeg (each distinct picture becomes one transparent PNG).
import type { EncodeProgress } from './encode.lib';
import { runFFmpeg } from './encode.lib';
import { convertTo, probeMedia } from './mb-media.lib';
import { MediaInputError } from './run-media.lib';
import { parseTime } from './trim.lib';

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Paint what is on screen at `timeSec` onto a `w`×`h` picture. */
export type DrawOverlay = (ctx: Ctx2D, w: number, h: number, timeSec: number) => void;
export interface TimeRange { start: number; end: number }
export interface OverlaySegment extends TimeRange { active: number[] }

export const OVERLAY_FONTS = {
  sans: 'Arial, Helvetica, "Liberation Sans", sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  bold: 'Impact, "Arial Black", "Arial Narrow", sans-serif',
  mono: '"Courier New", Courier, monospace',
} as const;
export type OverlayFont = keyof typeof OVERLAY_FONTS;

/** The stretches of time during which the picture on top doesn't change. */
export function overlaySegments(ranges: TimeRange[]): OverlaySegment[] {
  const used = ranges.map((r, i) => ({ ...r, i })).filter(r => r.end > r.start && r.end > 0);
  const edges = [...new Set([0, ...used.flatMap(r => [Math.max(0, r.start), r.end])])].filter(Number.isFinite).sort((a, b) => a - b);
  return edges.map((start, k) => ({
    start, end: edges[k + 1] ?? Infinity,
    active: used.filter(r => r.start <= start && r.end > start).map(r => r.i),
  }));
}

/** ffmpeg's playlist of overlay pictures. */
export function concatList(segments: OverlaySegment[], names: string[]): string {
  return 'ffconcat version 1.0\n' + segments.map((s, i) => `file ${names[i]}\n${Number.isFinite(s.end) ? `duration ${Math.round((s.end - s.start) * 1e6) / 1e6}\n` : ''}`).join('');
}

/** ffmpeg arguments: `in` with the pictures of list.txt on top → out.mp4. */
export function ffmpegOverlayArgs(): string[] {
  return ['-i', 'in', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-filter_complex',
    '[0:v][1:v]overlay=0:0:eof_action=repeat,crop=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p[v]', '-map', '[v]', '-map', '0:a?',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', 'out.mp4'];
}

/** Break text into lines no wider than `max`; a word too long for a line is split. */
export function wrapText(text: string, max: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.trim().split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next) <= max) { line = next; continue; }
      if (line) out.push(line);
      line = '';
      for (const ch of word) {
        if (line && measure(line + ch) > max) { out.push(line); line = ''; }
        line += ch;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

/** "1:02,5", "1:02.5" or "62.5" → seconds; null when it isn't a time. */
export const parseClock = (s: string): number | null => parseTime(s.replace(',', '.'));

/** Seconds → "1:02.5" (up to hundredths). */
export function clockText(sec: number): string {
  const cs = Math.max(0, Math.round((Number.isFinite(sec) ? sec : 0) * 100));
  const h = Math.floor(cs / 360_000), m = Math.floor(cs / 6000) % 60, s = Math.floor(cs / 100) % 60, f = cs % 100;
  const frac = f ? `.${String(f).padStart(2, '0').replace(/0$/, '')}` : '';
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s).padStart(2, '0')}${frac}`;
}

export interface TextLook { font: OverlayFont; color: string; outline: string; outlineOn: boolean; box: boolean }

/** Set up a context for text of `px` height and return its wrapped lines and size. */
export function layoutText(ctx: Ctx2D, text: string, font: OverlayFont, px: number, maxWidth: number): { lines: string[]; width: number; height: number; lineHeight: number } {
  ctx.font = `${font === 'bold' ? '' : 'bold '}${px}px ${OVERLAY_FONTS[font]}`;
  const lines = wrapText(text, maxWidth, s => ctx.measureText(s).width);
  const lineHeight = px * 1.25;
  return { lines, width: Math.max(0, ...lines.map(l => ctx.measureText(l).width)), height: lines.length * lineHeight, lineHeight };
}

/** Paint lines centred on `cx`, the first line's top at `top` (after layoutText set the font). */
export function paintLines(ctx: Ctx2D, l: ReturnType<typeof layoutText>, cx: number, top: number, px: number, look: TextLook): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if (look.box && l.lines.length) {
    const pad = px * 0.3;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(cx - l.width / 2 - pad, top - pad / 2, l.width + pad * 2, l.height + pad);
  }
  l.lines.forEach((line, i) => {
    const y = top + (i + 0.5) * l.lineHeight;
    if (look.outlineOn) { ctx.strokeStyle = look.outline; ctx.lineWidth = Math.max(2, px * 0.16); ctx.strokeText(line, cx, y); }
    ctx.fillStyle = look.color;
    ctx.fillText(line, cx, y);
  });
}

// ── Browser side ────────────────────────────────────────────────────────────

const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);

/** Burn the overlay in on mediabunny → MP4; the sound is copied when it fits. */
export async function mbOverlay(file: Blob, draw: DrawOverlay, onProgress?: EncodeProgress, signal?: AbortSignal): Promise<Blob> {
  const { loadMediabunny } = await import('@/services/media/mediabunny.service');
  const mb = await loadMediabunny();
  const { video } = await probeMedia(file);
  if (!video) throw new MediaInputError('no-video');
  const turned = video.rotation % 180 !== 0;
  const w = even(turned ? video.height : video.width), h = even(turned ? video.width : video.height);
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d', { alpha: false }) as Ctx2D;
  return convertTo(file, 'mp4', {
    video: {
      codec: 'avc', bitrate: mb.QUALITY_HIGH, forceTranscode: true, processedWidth: w, processedHeight: h,
      process: sample => {
        sample.draw(ctx, 0, 0, w, h);
        ctx.save();
        draw(ctx, w, h, sample.timestamp);
        ctx.restore();
        return canvas;
      },
    },
    audio: {},
  }, onProgress, signal);
}

/** Burn the overlay in with ffmpeg: one PNG per distinct picture. */
export async function ffmpegOverlay(file: Blob, size: { w: number; h: number }, ranges: TimeRange[], draw: DrawOverlay, onProgress?: EncodeProgress): Promise<Blob> {
  const segments = overlaySegments(ranges);
  const canvas = document.createElement('canvas');
  canvas.width = size.w; canvas.height = size.h;
  const ctx = canvas.getContext('2d')!;
  const files: Record<string, Blob> = { in: file };
  const names: string[] = [];
  for (const [i, s] of segments.entries()) {
    const name = s.active.length ? `s${i}.png` : 'blank.png';
    names.push(name);
    if (files[name]) continue;
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.save();
    if (s.active.length) draw(ctx, size.w, size.h, s.start);
    ctx.restore();
    files[name] = await new Promise<Blob>((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('png'))), 'image/png'));
  }
  files['list.txt'] = new Blob([concatList(segments, names)]);
  return runFFmpeg(files, ffmpegOverlayArgs(), { name: 'out.mp4', mime: 'video/mp4' }, onProgress);
}

/** The first picture of a video the browser can't play, for previews and its size. */
export function ffmpegStill(file: Blob): Promise<Blob> {
  return runFFmpeg({ in: file }, ['-i', 'in', '-frames:v', '1', '-y', 'still.png'], { name: 'still.png', mime: 'image/png' });
}
