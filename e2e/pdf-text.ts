/** Text runs of a PDF page with their place on the page as shown (points, origin top-left). */
export async function pdfTextAt(bytes: Uint8Array, pageNumber = 1): Promise<{ str: string; x: number; y: number; width: number }[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const page = await pdf.getPage(pageNumber);
  const vp = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  return content.items.flatMap(i => {
    if (!('str' in i) || !i.str.trim()) return [];
    const [x, y] = vp.convertToViewportPoint(i.transform[4], i.transform[5]);
    return [{ str: i.str, x, y, width: i.width }];
  });
}
