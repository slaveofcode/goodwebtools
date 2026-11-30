// @vitest-environment node
// Joining same-format clips is a packet copy: no WebCodecs needed, so it runs on real mediabunny here.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readClipInfo, copyCompatible, mbMergeCopy } from './video-merge.lib';
import { loadMediabunny } from '@/services/media/mediabunny.service';

const FIX = join(__dirname, '..', '..', '..', 'e2e', 'fixtures', 'media');
const blob = (name: string) => new Blob([readFileSync(join(FIX, name))]);

describe('mbMergeCopy', () => {
  it('joins two copies of a clip into one twice as long, keeping every frame', async () => {
    const files = [blob('clip-h264-aac.mp4'), blob('clip-h264-aac.mp4')];
    const infos = await Promise.all(files.map(readClipInfo));
    expect(copyCompatible(infos)).toBe(true);
    const { blob: out, ext } = await mbMergeCopy(files, infos);
    expect(ext).toBe('mp4');
    const mb = await loadMediabunny();
    const input = new mb.Input({ source: new mb.BlobSource(out), formats: mb.ALL_FORMATS });
    const src = new mb.Input({ source: new mb.BlobSource(files[0]), formats: mb.ALL_FORMATS });
    expect(await input.computeDuration()).toBeCloseTo(6, 0);
    const frames = (await (await input.getPrimaryVideoTrack())!.computePacketStats()).packetCount;
    const srcFrames = (await (await src.getPrimaryVideoTrack())!.computePacketStats()).packetCount;
    expect(frames).toBe(srcFrames * 2);
    expect(await (await input.getPrimaryAudioTrack())!.getCodec()).toBe('aac');
  });
  it('says clips of different formats need re-encoding', async () => {
    const infos = await Promise.all([blob('clip-h264-aac.mp4'), blob('clip-vp9-opus.webm')].map(readClipInfo));
    expect(copyCompatible(infos)).toBe(false);
  });
});
