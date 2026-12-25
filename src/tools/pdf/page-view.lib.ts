// Drawing on an existing PDF page "as shown": a page can be turned (/Rotate),
// cropped (CropBox with an offset) or scaled (UserUnit). viewMatrix maps the
// upright page a reader sees onto the page's own coordinates, so tools can draw
// in shown points and never think about rotation. Shared by Edit PDF and OCR.
import { PDFDocument, PDFName, PDFNumber, concatTransformationMatrix, popGraphicsState, pushGraphicsState, type PDFPage } from 'pdf-lib';

export interface PdfBox { x: number; y: number; width: number; height: number }
export type Matrix = [number, number, number, number, number, number];

/** The PDF is encrypted, so it can't be changed before the password is removed. */
export class PdfPasswordError extends Error {
  constructor() {
    super('This PDF is protected with a password.');
    this.name = 'PdfPasswordError';
  }
}

/** pdf.js and pdf-lib each have their own "needs a password" error. */
export function isPasswordError(e: unknown): boolean {
  return e instanceof PdfPasswordError || (e as { name?: string } | null)?.name === 'PasswordException';
}

// pdf-lib's EncryptedPDFError is transpiled to ES5, so instanceof doesn't work on it.
const isEncryptedError = (e: unknown) => e instanceof Error && /is encrypted/i.test(e.message);

export const normalizeAngle = (deg: number) => (((Math.round(deg / 90) * 90) % 360) + 360) % 360;

/**
 * Matrix from the page as shown (origin bottom-left, y up, in shown points) to
 * the page's own coordinates. `rotation` is clockwise, `unit` the UserUnit.
 */
export function viewMatrix(box: PdfBox, rotation: number, unit = 1): Matrix {
  const s = 1 / unit;
  const { x, y, width: w, height: h } = box;
  const r = normalizeAngle(rotation);
  if (r === 90) return [0, s, -s, 0, x + w, y];
  if (r === 180) return [-s, 0, 0, -s, x + w, y + h];
  if (r === 270) return [0, -s, s, 0, x, y + h];
  return [s, 0, 0, s, x, y];
}

export function applyMatrix(m: Matrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

export interface PageView { box: PdfBox; rotation: number; unit: number; width: number; height: number }

/** What a viewer shows of a page: the CropBox inside the MediaBox, turned and scaled. */
export function pageView(page: PDFPage, extraRotation = 0): PageView {
  const media = page.getMediaBox();
  const crop = page.getCropBox();
  const x0 = Math.max(media.x, crop.x), y0 = Math.max(media.y, crop.y);
  const x1 = Math.min(media.x + media.width, crop.x + crop.width), y1 = Math.min(media.y + media.height, crop.y + crop.height);
  const box = x1 > x0 && y1 > y0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : media;
  const rotation = normalizeAngle(page.getRotation().angle + extraRotation);
  const userUnit = page.node.lookup(PDFName.of('UserUnit'));
  const unit = userUnit instanceof PDFNumber && userUnit.asNumber() > 0 ? userUnit.asNumber() : 1;
  const w = box.width * unit, h = box.height * unit;
  const turned = rotation % 180 !== 0;
  return { box, rotation, unit, width: turned ? h : w, height: turned ? w : h };
}

/** Run `draw` with the page's drawing coordinates set to the page as shown. */
export function drawInView(page: PDFPage, view: PageView, draw: () => void): void {
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...viewMatrix(view.box, view.rotation, view.unit)));
  draw();
  page.pushOperators(popGraphicsState());
}

/**
 * Open a PDF for in-place changes. The original bytes are tried first, so links,
 * bookmarks, form fields and page content stay as they are; `normalize` (mupdf)
 * rewrites the files pdf-lib can't parse. Encrypted files are refused.
 */
export async function loadEditablePdf(bytes: Uint8Array, normalize: () => Promise<Uint8Array>): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (isEncryptedError(e)) throw new PdfPasswordError();
  }
  try {
    return await PDFDocument.load(await normalize(), { updateMetadata: false });
  } catch (e) {
    if (isEncryptedError(e)) throw new PdfPasswordError();
    throw e;
  }
}
