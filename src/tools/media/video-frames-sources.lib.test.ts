import { describe, it, expect, vi, afterEach } from 'vitest';
import { unzipSync } from 'fflate';
import { classifyVideoLink, linkFileName, fetchVideoFile, VideoLinkError, sourceRect, createFrameZip, MAX_LINK_BYTES } from './video-frames-sources.lib';

describe('classifyVideoLink', () => {
  it('accepts a direct http(s) video link', () => {
    expect(classifyVideoLink(' https://cdn.example.com/a/clip.mp4?x=1 ')).toEqual({ kind: 'ok', url: 'https://cdn.example.com/a/clip.mp4?x=1' });
  });
  it('rejects text that is not an http(s) link', () => {
    expect(classifyVideoLink('')).toEqual({ kind: 'invalid' });
    expect(classifyVideoLink('clip.mp4')).toEqual({ kind: 'invalid' });
    expect(classifyVideoLink('ftp://example.com/clip.mp4')).toEqual({ kind: 'invalid' });
    expect(classifyVideoLink('javascript:alert(1)')).toEqual({ kind: 'invalid' });
  });
  it('names streaming sites, which never serve a plain video file', () => {
    expect(classifyVideoLink('https://www.youtube.com/watch?v=abc')).toEqual({ kind: 'stream-site', site: 'YouTube' });
    expect(classifyVideoLink('https://youtu.be/abc')).toEqual({ kind: 'stream-site', site: 'YouTube' });
    expect(classifyVideoLink('https://m.youtube.com/shorts/abc')).toEqual({ kind: 'stream-site', site: 'YouTube' });
    expect(classifyVideoLink('https://vimeo.com/123')).toEqual({ kind: 'stream-site', site: 'Vimeo' });
    expect(classifyVideoLink('https://www.tiktok.com/@a/video/1')).toEqual({ kind: 'stream-site', site: 'TikTok' });
    expect(classifyVideoLink('https://www.instagram.com/reel/x/')).toEqual({ kind: 'stream-site', site: 'Instagram' });
    expect(classifyVideoLink('https://x.com/a/status/1')).toEqual({ kind: 'stream-site', site: 'X' });
  });
  it('does not mistake look-alike hosts for streaming sites', () => {
    expect(classifyVideoLink('https://notyoutube.com/clip.mp4').kind).toBe('ok');
    expect(classifyVideoLink('https://youtube.com.example.org/clip.mp4').kind).toBe('ok');
  });
});

describe('linkFileName', () => {
  it('takes the last path part, decoded', () => {
    expect(linkFileName('https://cdn.example.com/a/My%20clip.mp4?sig=1#t=3')).toBe('My clip.mp4');
  });
  it('falls back to "video" for a bare host or folder link', () => {
    expect(linkFileName('https://cdn.example.com/')).toBe('video');
    expect(linkFileName('https://cdn.example.com/videos/')).toBe('videos');
  });
  it('drops characters that are unsafe in file names', () => {
    expect(linkFileName('https://e.com/a%2Fb%3Ac.webm')).toBe('a_b_c.webm');
  });
});

describe('sourceRect', () => {
  it('is the whole frame without a crop', () => {
    expect(sourceRect(null, 1920, 1080)).toEqual({ left: 0, top: 0, width: 1920, height: 1080 });
  });
  it('keeps a crop inside the frame', () => {
    expect(sourceRect({ left: 1800, top: -5, width: 400, height: 300 }, 1920, 1080)).toEqual({ left: 1520, top: 0, width: 400, height: 300 });
  });
});

describe('createFrameZip', () => {
  it('stores frames in order and gives one zip', async () => {
    const z = await createFrameZip();
    await z.add('a.png', new Blob([new Uint8Array([1, 2, 3])]));
    await z.add('b.png', new Blob([new Uint8Array([4])]));
    const out = z.finish();
    expect(out.type).toBe('application/zip');
    const files = unzipSync(new Uint8Array(await out.arrayBuffer()));
    expect(Object.keys(files)).toEqual(['a.png', 'b.png']);
    expect([...files['a.png']]).toEqual([1, 2, 3]);
    expect(z.count).toBe(2);
  });
});

describe('fetchVideoFile', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const respond = (body: BodyInit | null, init: ResponseInit & { headers?: Record<string, string> } = {}) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, init)));

  it('downloads the video into a File named after the link, reporting progress', async () => {
    respond(new Uint8Array(10), { headers: { 'content-type': 'video/mp4', 'content-length': '10' } });
    const seen: number[] = [];
    const f = await fetchVideoFile('https://cdn.example.com/clip.mp4', p => seen.push(p));
    expect(f.name).toBe('clip.mp4');
    expect(f.type).toBe('video/mp4');
    expect(f.size).toBe(10);
    expect(seen.at(-1)).toBe(1);
  });
  it('says when the server blocks reading from other sites (CORS)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(fetchVideoFile('https://cdn.example.com/clip.mp4')).rejects.toMatchObject({ code: 'blocked' });
  });
  it('reports an HTTP error status', async () => {
    respond('nope', { status: 404 });
    await expect(fetchVideoFile('https://cdn.example.com/clip.mp4')).rejects.toMatchObject({ code: 'http', status: 404 });
  });
  it('rejects a web page instead of a video', async () => {
    respond('<html></html>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
    await expect(fetchVideoFile('https://cdn.example.com/watch')).rejects.toMatchObject({ code: 'not-video' });
  });
  it('rejects a file that is too big before downloading it', async () => {
    respond(new Uint8Array(1), { headers: { 'content-type': 'video/mp4', 'content-length': String(MAX_LINK_BYTES + 1) } });
    await expect(fetchVideoFile('https://cdn.example.com/big.mp4')).rejects.toBeInstanceOf(VideoLinkError);
    await expect(fetchVideoFile('https://cdn.example.com/big.mp4')).rejects.toMatchObject({ code: 'too-big' });
  });
  it('passes the abort signal on', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => { if (init?.signal?.aborted) throw new DOMException('x', 'AbortError'); return new Response(''); }));
    await expect(fetchVideoFile('https://cdn.example.com/clip.mp4', undefined, ctrl.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });
});
