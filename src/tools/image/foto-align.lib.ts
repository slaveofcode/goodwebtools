/**
 * Framing feedback and automatic head alignment for the ID-photo (pas foto)
 * camera flow. Pure and framework-free: the island feeds in a detected face
 * box, this decides what to tell the user and what zoom/offset makes the head
 * land on the passport guide.
 *
 * Coordinates are pixels in the source frame (video frame or still image).
 */
import { HEAD_GUIDE } from './pas-foto.lib';

export interface FaceBox { x: number; y: number; w: number; h: number }

/**
 * Where the head actually sits relative to MediaPipe's (square) face box.
 *
 * Calibrated against a real detection rather than guessed: on a sample photo
 * the detector returned a 436px box while the true crown-to-chin height was
 * ~521px, with the chin sitting slightly ABOVE the box bottom. The earlier
 * 1.4 factor overestimated the head by ~17%, which made the tool report
 * "framing looks good" while the subject was still too far from the camera.
 */
export const CHIN_AT = 0.88;      // chin, as a fraction down the box
export const CROWN_ABOVE = 0.32;  // crown, as a fraction of box height above its top
export const HEAD_TO_FACE = CHIN_AT + CROWN_ABOVE; // 1.20

/** Estimated crown/chin/centre of the head from a detected face box. */
export function headFromFace(face: FaceBox): { crownY: number; chinY: number; cx: number; headH: number } {
  const chinY = face.y + face.h * CHIN_AT;
  const crownY = face.y - face.h * CROWN_ABOVE;
  return { crownY, chinY, cx: face.x + face.w / 2, headH: chinY - crownY };
}

export type FramingStatus = 'ok' | 'no-face' | 'too-close' | 'too-far' | 'off-center' | 'too-high' | 'too-low';

export interface FramingOptions {
  /** Tolerance on head height as a fraction of the target (default ±18%). */
  sizeTolerance?: number;
  /** Horizontal tolerance as a fraction of frame width (default 8%). */
  centerTolerance?: number;
  /** Vertical tolerance on the crown as a fraction of frame height (default 10%). */
  verticalTolerance?: number;
}

/**
 * Compare a detected face against the passport guide for a frame of the given
 * size, and say what the user should change. Checks size first (the most
 * common problem), then centring, then height.
 */
export function framingFeedback(
  face: FaceBox | null,
  frameW: number,
  frameH: number,
  opts: FramingOptions = {},
): FramingStatus {
  if (!face || face.w <= 0 || face.h <= 0) return 'no-face';
  const { sizeTolerance = 0.18, centerTolerance = 0.08, verticalTolerance = 0.1 } = opts;

  const { crownY, headH, cx } = headFromFace(face);
  const targetHeadH = (HEAD_GUIDE.chin - HEAD_GUIDE.crown) * frameH;

  const sizeRatio = headH / targetHeadH;
  if (sizeRatio > 1 + sizeTolerance) return 'too-close';
  if (sizeRatio < 1 - sizeTolerance) return 'too-far';

  if (Math.abs(cx - frameW / 2) > centerTolerance * frameW) return 'off-center';

  const targetCrownY = HEAD_GUIDE.crown * frameH;
  const dy = crownY - targetCrownY;
  if (dy < -verticalTolerance * frameH) return 'too-high';
  if (dy > verticalTolerance * frameH) return 'too-low';

  return 'ok';
}

/**
 * The centred region of a source frame that a "cover" fit keeps for a photo of
 * the given aspect — i.e. exactly what the preview shows at zoom 1, offset 0.
 * The live camera guide is drawn over this rect so what you frame is what you get.
 */
export function coverCropRect(srcW: number, srcH: number, photoW: number, photoH: number): { x: number; y: number; w: number; h: number } {
  const cover = Math.max(photoW / srcW, photoH / srcH);
  const w = photoW / cover;
  const h = photoH / cover;
  return { x: (srcW - w) / 2, y: (srcH - h) / 2, w, h };
}

export interface AlignTransform { zoom: number; offsetY: number }

/**
 * Compute the {zoom, offsetY} that the preview compositor needs so the
 * detected head lands on the passport guide.
 *
 * The compositor scales the image to *cover* a W×H photo frame, multiplies by
 * `zoom`, centres it, then shifts it by `offsetY * H`. This inverts that:
 * pick the zoom that makes the head the target height, then the offset that
 * puts the crown on the guide line.
 */
export function alignTransform(
  face: FaceBox,
  imgW: number,
  imgH: number,
  photoW: number,
  photoH: number,
  limits: { minZoom?: number; maxZoom?: number } = {},
): AlignTransform {
  const { minZoom = 0.5, maxZoom = 3 } = limits;
  // Work in the photo frame's own pixels; only ratios matter.
  const W = photoW;
  const H = photoH;
  const cover = Math.max(W / imgW, H / imgH);

  const { crownY, headH, cx } = headFromFace(face);
  const targetHeadH = (HEAD_GUIDE.chin - HEAD_GUIDE.crown) * H;

  // headH scales with (cover * zoom), so solve for the zoom that matches.
  const rawZoom = targetHeadH / (headH * cover);
  const zoom = Math.min(maxZoom, Math.max(minZoom, rawZoom));

  const s = cover * zoom;
  const dh = imgH * s;
  // Where the crown lands with offsetY = 0 …
  const baseCrown = (H - dh) / 2 + crownY * s;
  // … and how far it must move to reach the guide line.
  // ±1 frame-height of travel: a small (distant) face needs a large zoom, and
  // a large zoom needs a correspondingly large shift to bring the crown up.
  // ±0.5 was too tight and left such photos visibly misaligned.
  const targetCrown = HEAD_GUIDE.crown * H;
  const offsetY = Math.max(-1, Math.min(1, (targetCrown - baseCrown) / H));

  // cx is unused for now (the compositor centres horizontally), but a face far
  // off-centre is reported by framingFeedback so the user can recentre.
  void cx;

  return { zoom: Number(zoom.toFixed(3)), offsetY: Number(offsetY.toFixed(3)) };
}

export interface Rect { x: number; y: number; w: number; h: number }
export interface Point { x: number; y: number }

/**
 * The photo-shaped region of a source frame that puts THIS face on the
 * passport guide: crown on the top line, chin on the bottom line, head
 * centred. The live guide follows the face by drawing this rect, and capture
 * crops to it, so the user never has to line up with a fixed overlay.
 */
export function faceCropRect(face: FaceBox, photoW: number, photoH: number): Rect {
  const { crownY, headH, cx } = headFromFace(face);
  const h = headH / (HEAD_GUIDE.chin - HEAD_GUIDE.crown);
  const w = h * (photoW / photoH);
  return { x: cx - w / 2, y: crownY - HEAD_GUIDE.crown * h, w, h };
}

/** Slide a rect back inside the frame, or null when it is bigger than the frame. */
export function fitRectInFrame(r: Rect, srcW: number, srcH: number): Rect | null {
  if (r.w > srcW || r.h > srcH) return null;
  return {
    x: Math.min(Math.max(r.x, 0), srcW - r.w),
    y: Math.min(Math.max(r.y, 0), srcH - r.h),
    w: r.w,
    h: r.h,
  };
}

export type FollowStatus =
  | 'ok' | 'no-face' | 'too-close' | 'too-far'
  | 'no-room-top' | 'no-room-bottom' | 'no-room-side'
  | 'turned' | 'tilted';

/** Smallest photo area, as a fraction of the frame's short side, that still prints sharply. */
export const MIN_PHOTO_FRACTION = 0.4;
/** Nose offset from the eye midpoint, as a fraction of eye distance, beyond which the head is turned. */
export const MAX_TURN = 0.2;
/** Largest eye-line tilt, in degrees. */
export const MAX_TILT_DEG = 8;

/**
 * Framing advice for the guide that follows the face. Position in the frame
 * doesn't matter any more — only that the photo area around the head fits in
 * the frame, is big enough, and the face looks straight at the camera.
 *
 * `keypoints` are BlazeFace's in pixels: right eye, left eye, nose tip, …
 * Without them the pose checks are skipped.
 */
export function followFraming(
  face: FaceBox | null,
  keypoints: Point[] | null,
  srcW: number,
  srcH: number,
  photoW: number,
  photoH: number,
): FollowStatus {
  if (!face || face.w <= 0 || face.h <= 0) return 'no-face';
  const r = faceCropRect(face, photoW, photoH);

  if (r.w > srcW || r.h > srcH) return 'too-close';
  if (r.h < MIN_PHOTO_FRACTION * Math.min(srcW, srcH)) return 'too-far';
  if (r.x < 0 || r.x + r.w > srcW) return 'no-room-side';
  if (r.y < 0) return 'no-room-top';
  if (r.y + r.h > srcH) return 'no-room-bottom';

  if (keypoints && keypoints.length >= 3) {
    const [re, le, nose] = keypoints;
    const dx = le.x - re.x;
    const dy = le.y - re.y;
    const eyeDist = Math.hypot(dx, dy);
    if (eyeDist > 0) {
      const midX = (re.x + le.x) / 2;
      if (Math.abs(nose.x - midX) / eyeDist > MAX_TURN) return 'turned';
      const tilt = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
      if (Math.min(tilt, 180 - tilt) > MAX_TILT_DEG) return 'tilted';
    }
  }
  return 'ok';
}
