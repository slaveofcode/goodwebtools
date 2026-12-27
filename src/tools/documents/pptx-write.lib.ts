// Writes a PowerPoint file (.pptx, Office Open XML) from pictures and placed text.
import { createZip } from '@/tools/files/zip.lib';
import type { BoxLine, TextBox } from '@/tools/pdf/pdf-slides.lib';

export interface Slide {
  /** size of the page this slide is made from, in points */
  width: number; height: number;
  boxes: TextBox[];
  /** `behind`: background of the slide, else a picture that can be moved */
  picture?: { bytes: Uint8Array; type: 'png' | 'jpeg'; behind: boolean; label?: string };
  /** plain background colour, as RRGGBB */
  color?: string;
}
export interface Deck { /** points */ width: number; height: number; slides: Slide[]; title: string }

const EMU = 12700; // to a point
const emu = (n: number) => Math.round(n * EMU);
const xml = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '');
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (list: [string, string][]) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${type.startsWith('http') ? type : `${REL}/${type}`}" Target="${target}"/>`).join('')}</Relationships>`;

/** PowerPoint takes slides from 1 to 56 inches. */
export function slideSize(w: number, h: number): { width: number; height: number } {
  const k = Math.min(1, 4032 / Math.max(w, h)), up = Math.max(1, Math.min(72 / Math.min(w * k, h * k), 4032 / Math.max(w * k, h * k)));
  const fit = (n: number) => Math.min(4032, Math.max(72, Math.round(n * k * up * 100) / 100));
  return { width: fit(w), height: fit(h) };
}

const ASCENT = 0.91, DESCENT = 0.21; // of the letter size, for the usual fonts

function textBox(b: TextBox, id: number, k: number, dx: number, dy: number): string {
  const first = b.lines[0], last = b.lines[b.lines.length - 1], step = b.step ? (last.y - first.y) / (b.lines.length - 1) : 0;
  // With a fixed line height, the extra space is above the letters.
  const top = first.y - (step ? Math.max(step - DESCENT * b.size, 0.6 * b.size) : ASCENT * b.size), bottom = last.y + DESCENT * b.size, w = Math.max(b.right - b.x, 1), h = Math.max(bottom - top, 1);
  // The frame is written as if it were upright and then turned around its middle.
  const rad = (b.angle * Math.PI) / 180, mx = b.x + w / 2, my = top + h / 2, cx = mx * Math.cos(rad) - my * Math.sin(rad), cy = mx * Math.sin(rad) + my * Math.cos(rad);
  const rot = Math.round((((b.angle % 360) + 360) % 360) * 60000);
  const line = (l: BoxLine, i: number) => {
    const space = step ? `<a:lnSpc><a:spcPts val="${Math.round(step * k * 100)}"/></a:lnSpc>` : '';
    const runs = l.runs.map(r => `<a:r><a:rPr lang="en-US" sz="${Math.min(400000, Math.max(100, Math.round(r.size * k * 100)))}"${r.bold ? ' b="1"' : ' b="0"'}${r.italic ? ' i="1"' : ' i="0"'}${r.shift ? ` baseline="${r.shift > 0 ? 30000 : -25000}"` : ''} dirty="0"><a:solidFill>${r.alpha < 0.99 ? `<a:srgbClr val="${r.color}"><a:alpha val="${Math.round(r.alpha * 100000)}"/></a:srgbClr>` : `<a:srgbClr val="${r.color}"/>`}</a:solidFill><a:latin typeface="${xml(r.font)}"/><a:ea typeface="${xml(r.font)}"/><a:cs typeface="${xml(r.font)}"/></a:rPr><a:t>${xml(r.text)}</a:t></a:r>`).join('');
    return `<a:p><a:pPr algn="${b.align}"${i === 0 && b.indent ? ` indent="${emu(b.indent * k)}"` : ''}>${space}<a:spcBef><a:spcPts val="0"/></a:spcBef></a:pPr>${runs}</a:p>`;
  };
  const name = xml(first.runs.map(r => r.text).join('').slice(0, 40));
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name || `Text ${id}`}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm${rot ? ` rot="${rot}"` : ''}><a:off x="${emu(cx * k + dx - (w * k) / 2)}" y="${emu(cy * k + dy - (h * k) / 2)}"/><a:ext cx="${emu(w * k)}" cy="${emu(h * k)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t" rtlCol="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>${b.lines.map(line).join('')}</p:txBody></p:sp>`;
}

const TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

function slideXml(s: Slide, deck: Deck): string {
  // Pages of another size are made to fit and put in the middle.
  const k = Math.min(deck.width / s.width, deck.height / s.height), dx = (deck.width - s.width * k) / 2, dy = (deck.height - s.height * k) / 2;
  const behind = !!s.picture?.behind && dx < 0.5 && dy < 0.5;
  const bg = behind ? '<p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="rId2"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>'
    : s.color ? `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>` : '';
  const pic = s.picture && !behind ? `<p:pic><p:nvPicPr><p:cNvPr id="2" name="Picture" descr="${xml(s.picture.label ?? '')}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${emu(dx)}" y="${emu(dy)}"/><a:ext cx="${emu(s.width * k)}" cy="${emu(s.height * k)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>` : '';
  return `${HEAD}<p:sld ${NS}><p:cSld>${bg}<p:spTree>${TREE}${pic}${s.boxes.map((b, i) => textBox(b, i + 3, k, dx, dy)).join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

const color = (name: string, hex: string) => `<a:${name}><a:srgbClr val="${hex}"/></a:${name}>`;
const fills = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3), line = (w: number) => `<a:ln w="${w}"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>`;
const THEME = `${HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Plain"><a:themeElements><a:clrScheme name="Plain">${[['dk1', '000000'], ['lt1', 'FFFFFF'], ['dk2', '44546A'], ['lt2', 'E7E6E6'], ['accent1', '4472C4'], ['accent2', 'ED7D31'], ['accent3', 'A5A5A5'], ['accent4', 'FFC000'], ['accent5', '5B9BD5'], ['accent6', '70AD47'], ['hlink', '0563C1'], ['folHlink', '954F72']].map(([n, c]) => color(n, c)).join('')}</a:clrScheme><a:fontScheme name="Plain"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Plain"><a:fillStyleLst>${fills}</a:fillStyleLst><a:lnStyleLst>${line(6350)}${line(12700)}${line(19050)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fills}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
const MASTER = `${HEAD}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${TREE}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`;
const LAYOUT = `${HEAD}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${TREE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

export function buildPptx(deck: Deck): Uint8Array<ArrayBuffer> {
  const files: { name: string; data: Uint8Array }[] = [], types: [string, string][] = [];
  const main = 'application/vnd.openxmlformats-officedocument.presentationml';
  const put = (name: string, content: string | Uint8Array, type?: string) => { files.push({ name, data: typeof content === 'string' ? new TextEncoder().encode(content) : content }); if (type) types.push([name, type]); };
  put('ppt/presentation.xml', `${HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${deck.slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${emu(deck.width)}" cy="${emu(deck.height)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`, `${main}.presentation.main+xml`);
  put('ppt/_rels/presentation.xml.rels', rels([['slideMaster', 'slideMasters/slideMaster1.xml'], ['theme', 'theme/theme1.xml'], ...deck.slides.map((_, i): [string, string] => ['slide', `slides/slide${i + 1}.xml`])]));
  put('ppt/slideMasters/slideMaster1.xml', MASTER, `${main}.slideMaster+xml`);
  put('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']]));
  put('ppt/slideLayouts/slideLayout1.xml', LAYOUT, `${main}.slideLayout+xml`);
  put('ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['slideMaster', '../slideMasters/slideMaster1.xml']]));
  put('ppt/theme/theme1.xml', THEME, 'application/vnd.openxmlformats-officedocument.theme+xml');
  deck.slides.forEach((s, i) => {
    put(`ppt/slides/slide${i + 1}.xml`, slideXml(s, deck), `${main}.slide+xml`);
    const image = s.picture && `image${i + 1}.${s.picture.type}`;
    put(`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([['slideLayout', '../slideLayouts/slideLayout1.xml'], ...(image ? [['image', `../media/${image}`] as [string, string]] : [])]));
    if (image) put(`ppt/media/${image}`, s.picture!.bytes);
  });
  put('docProps/core.xml', `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(deck.title)}</dc:title></cp:coreProperties>`, 'application/vnd.openxmlformats-package.core-properties+xml');
  put('_rels/.rels', rels([['officeDocument', 'ppt/presentation.xml'], ['http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml']]));
  const list = `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>${types.map(([n, t]) => `<Override PartName="/${n}" ContentType="${t}"/>`).join('')}</Types>`;
  return createZip([{ name: '[Content_Types].xml', data: new TextEncoder().encode(list) }, ...files]) as Uint8Array<ArrayBuffer>;
}
