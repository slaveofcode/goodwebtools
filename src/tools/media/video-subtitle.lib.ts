// Add Subtitles to Video: which line shows when, and how it is painted.
import type { Cue } from './subtitle.lib';
import { layoutText, paintLines, type Ctx2D, type TextLook } from './video-overlay.lib';

export interface SubStyle extends TextLook {
  /** Letter height as a percentage of the video's shorter side. */
  size: number;
  /** 0 = top, 1 = bottom. */
  position: number;
}
export const DEFAULT_SUB_STYLE: SubStyle = { size: 6, position: 1, font: 'sans', color: '#ffffff', outline: '#000000', outlineOn: true, box: false };

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', nbsp: '\u00a0', quot: '"', apos: "'", lrm: '\u200e', rlm: '\u200f' };

/** The words of a cue without styling codes. */
export function cleanCueText(text: string): string {
  return text
    .replace(/<\/?[a-zA-Z][^>]*>|<\d[\d:.]*>/g, '')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/\\[Nn]/g, '\n')
    .replace(/&(\w+);/g, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m)
    .trim();
}

/** Cues that can be shown, cleaned and in order. */
export function usableCues(cues: Cue[]): Cue[] {
  return cues
    .map(c => ({ ...c, text: cleanCueText(c.text) }))
    .filter(c => c.text && Number.isFinite(c.start) && c.end > c.start)
    .sort((a, b) => a.start - b.start);
}

/** What is on screen at `t` (overlapping lines are stacked). */
export function activeText(cues: Cue[], t: number): string {
  return cues.filter(c => c.start <= t && t < c.end).map(c => c.text).join('\n');
}

/** Text of a subtitle file: UTF-8 or UTF-16, else the Windows encoding old files use. */
export function decodeSubtitleBytes(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Paint one subtitle on a w×h picture. */
export function drawSubtitles(ctx: Ctx2D, w: number, h: number, text: string, style: SubStyle): void {
  if (!text) return;
  const px = (Math.min(w, h) * style.size) / 100;
  const l = layoutText(ctx, text, style.font, px, w * 0.9);
  const margin = h * 0.04;
  const top = margin + Math.max(0, h - 2 * margin - l.height) * Math.min(1, Math.max(0, style.position));
  paintLines(ctx, l, w / 2, top, px, style);
}
