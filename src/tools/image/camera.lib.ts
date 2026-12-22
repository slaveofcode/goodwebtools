/** Capture the current frame of a playing <video> as a JPEG File. */
export async function frameToFile(
  video: HTMLVideoElement,
  name = 'camera-capture.jpg',
  region?: { x: number; y: number; w: number; h: number },
): Promise<File> {
  if (!video.videoWidth || !video.videoHeight) throw new Error('Camera frame is not ready yet.');
  const sx = region ? Math.round(region.x) : 0;
  const sy = region ? Math.round(region.y) : 0;
  const w = region ? Math.round(region.w) : video.videoWidth;
  const h = region ? Math.round(region.h) : video.videoHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported in this browser');
  ctx.drawImage(video, sx, sy, w, h, 0, 0, w, h);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode image'))), 'image/jpeg', 0.92),
  );
  return new File([blob], name, { type: 'image/jpeg' });
}
