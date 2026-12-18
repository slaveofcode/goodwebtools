// Video Frame Grabber — the other two sources besides a dropped file:
// a direct link to a video file (downloaded into the browser, then handled
// like a dropped file), and another tab or window shared with screen capture.
import { clampCrop, type CropRect } from './video-crop.lib';

export type { CropRect };

/** Links bigger than this are refused before the download starts (it is held in memory). */
export const MAX_LINK_BYTES = 2 * 1024 ** 3;

/** Sites whose pages play video but never hand out a plain video file. */
const STREAM_SITES: { site: string; hosts: string[] }[] = [
  { site: 'YouTube', hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'] },
  { site: 'Vimeo', hosts: ['vimeo.com'] },
  { site: 'TikTok', hosts: ['tiktok.com'] },
  { site: 'Instagram', hosts: ['instagram.com'] },
  { site: 'Facebook', hosts: ['facebook.com', 'fb.watch'] },
  { site: 'X', hosts: ['x.com', 'twitter.com'] },
  { site: 'Twitch', hosts: ['twitch.tv'] },
  { site: 'Dailymotion', hosts: ['dailymotion.com'] },
  { site: 'Netflix', hosts: ['netflix.com'] },
];

export type LinkCheck = { kind: 'ok'; url: string } | { kind: 'invalid' } | { kind: 'stream-site'; site: string };

export function classifyVideoLink(raw: string): LinkCheck {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return { kind: 'invalid' }; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { kind: 'invalid' };
  const host = u.hostname.toLowerCase();
  const hit = STREAM_SITES.find(s => s.hosts.some(h => host === h || host.endsWith(`.${h}`)));
  if (hit) return { kind: 'stream-site', site: hit.site };
  return { kind: 'ok', url: u.href };
}

/** https://x/a/My%20clip.mp4?sig=1 → 'My clip.mp4'; 'video' when the path has no name. */
export function linkFileName(url: string): string {
  let last = '';
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    last = parts.at(-1) ?? '';
    try { last = decodeURIComponent(last); } catch { /* keep it encoded */ }
  } catch { /* not a URL */ }
  const safe = [...last].map(ch => (ch.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(ch) ? '_' : ch)).join('').trim();
  return safe || 'video';
}

export type VideoLinkErrorCode = 'blocked' | 'http' | 'not-video' | 'too-big';

export class VideoLinkError extends Error {
  constructor(public code: VideoLinkErrorCode, public status = 0) {
    super(code);
    this.name = 'VideoLinkError';
  }
}

/**
 * Download a video file from a direct link. The server has to allow reading
 * from other sites (CORS); when it doesn't, fetch fails with a TypeError and
 * this throws VideoLinkError('blocked').
 */
export async function fetchVideoFile(url: string, onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<File> {
  let res: Response;
  try {
    res = await fetch(url, { signal, mode: 'cors', credentials: 'omit' });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new VideoLinkError('blocked');
  }
  if (!res.ok) throw new VideoLinkError('http', res.status);
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (type.startsWith('text/') || type === 'application/json') throw new VideoLinkError('not-video');
  const total = Number(res.headers.get('content-length')) || 0;
  if (total > MAX_LINK_BYTES) throw new VideoLinkError('too-big');
  const parts: BlobPart[] = [];
  let got = 0;
  if (res.body) {
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value as BlobPart);
      got += value.byteLength;
      if (got > MAX_LINK_BYTES) { await reader.cancel(); throw new VideoLinkError('too-big'); }
      if (total) onProgress?.(Math.min(1, got / total));
    }
  }
  onProgress?.(1);
  return new File(parts, linkFileName(res.url || url), { type: type || 'video/mp4' });
}

/** The part of a w×h frame to save: the crop (kept inside the frame), or all of it. */
export function sourceRect(crop: CropRect | null, w: number, h: number): CropRect {
  if (!crop) return { left: 0, top: 0, width: w, height: h };
  return clampCrop(crop, w, h);
}

/**
 * A zip that frames are added to as they're made. Images are stored, not
 * compressed again (they already are), so each frame is held once.
 */
export async function createFrameZip() {
  const fflate = await import('fflate');
  const parts: BlobPart[] = [];
  const archive = new fflate.Zip((err, chunk) => { if (!err) parts.push(chunk as BlobPart); });
  let count = 0;
  return {
    get count() { return count; },
    async add(name: string, blob: Blob) {
      const entry = new fflate.ZipPassThrough(name);
      archive.add(entry);
      entry.push(new Uint8Array(await blob.arrayBuffer()), true);
      count++;
    },
    finish(): Blob {
      archive.end();
      return new Blob(parts, { type: 'application/zip' });
    },
  };
}
