/**
 * A very small XLSX writer for printable tables. The spreadsheet library in this
 * project can't write borders, shading or print titles, and a sheet to fill in by
 * hand needs them. Only a fixed set of cell styles is offered.
 */
import { strToU8, zipSync } from 'fflate';

const STYLES = ['plain', 'title', 'bold', 'head', 'headOff', 'cell', 'center', 'off', 'small'] as const;
export type XStyle = (typeof STYLES)[number];
/** With a formula, `v` is the number shown until the file is recalculated. */
export interface XCell { v?: string | number; f?: string; s?: XStyle }
export interface XSheet {
  name: string;
  widths: number[];
  rows: (XCell | null)[][];
  heights?: (number | undefined)[];
  merges?: string[];
  landscape?: boolean;
  /** Paper: A4 (9) or folio (14, 8.5 × 13 inches). */
  paper?: 9 | 14;
  freeze?: { col: number; row: number };
  /** Rows (from 1) repeated on every printed page. */
  titleRows?: number | [number, number];
}

export function colName(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// XML 1.0 has no place for most control characters.
// eslint-disable-next-line no-control-regex
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const STYLE_XML = (() => {
  const side = (n: string) => `<${n} style="thin"><color rgb="FF555555"/></${n}>`;
  // [font, fill, border, horizontal, wrap]
  const xf: Record<XStyle, [number, number, number, string]> = {
    plain: [0, 0, 0, ''], title: [1, 0, 0, 'center'], bold: [2, 0, 0, ''], head: [2, 2, 1, 'center'], headOff: [3, 3, 1, 'center'], cell: [0, 0, 1, ''], center: [0, 0, 1, 'center'], off: [0, 3, 1, 'center'], small: [4, 0, 0, ''],
  };
  const font = (sz: number, bold = false, color = 'FF111111') => `<font>${bold ? '<b/>' : ''}<sz val="${sz}"/><color rgb="${color}"/><name val="Arial"/><family val="2"/></font>`;
  const fill = (c: string) => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`;
  return `${XML}<styleSheet xmlns="${NS}"><fonts count="5">${font(10)}${font(14, true)}${font(10, true)}${font(10, true, 'FFB91C1C')}${font(8)}</fonts>`
    + `<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('FFE5E7EB')}${fill('FFFBD5D5')}</fills>`
    + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(side).join('')}<diagonal/></border></borders>`
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${STYLES.length}">${STYLES.map(s => { const [f, l, b, h] = xf[s]; return `<xf numFmtId="0" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${h ? ` horizontal="${h}"` : ''}${s === 'head' || s === 'headOff' ? ' wrapText="1"' : ''}/></xf>`; }).join('')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
})();

const safeName = (s: string, i: number) => s.replace(/[\\/?*:[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31).replace(/^'|'$/g, '') || `Sheet${i + 1}`;

function sheetXml(s: XSheet): string {
  const rows = s.rows.map((r, y) => {
    const cells = r.map((c, x) => {
      if (!c) return '';
      const at = `r="${colName(x)}${y + 1}" s="${STYLES.indexOf(c.s ?? 'plain')}"`;
      if (c.f) return `<c ${at}><f>${esc(c.f)}</f><v>${Number(c.v) || 0}</v></c>`;
      if (typeof c.v === 'number' && Number.isFinite(c.v)) return `<c ${at}><v>${c.v}</v></c>`;
      return c.v ? `<c ${at} t="inlineStr"><is><t xml:space="preserve">${esc(String(c.v))}</t></is></c>` : `<c ${at}/>`;
    }).join('');
    const h = s.heights?.[y];
    return `<row r="${y + 1}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cells}</row>`;
  }).join('');
  const f = s.freeze;
  const pane = f ? `<pane${f.col ? ` xSplit="${f.col}"` : ''}${f.row ? ` ySplit="${f.row}"` : ''} topLeftCell="${colName(f.col)}${f.row + 1}" activePane="${f.col && f.row ? 'bottomRight' : f.row ? 'bottomLeft' : 'topRight'}" state="frozen"/>` : '';
  return `${XML}<worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
    + `<cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>`
    + (s.merges?.length ? `<mergeCells count="${s.merges.length}">${s.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '')
    + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
    + `<pageSetup paperSize="${s.paper ?? 9}" orientation="${s.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

export function xlsxBytes(sheets: XSheet[]): Uint8Array {
  const names = sheets.map((s, i) => safeName(s.name, i));
  const titles = sheets.map((s, i) => {
    if (!s.titleRows) return '';
    const [a, b] = typeof s.titleRows === 'number' ? [1, s.titleRows] : s.titleRows;
    return `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${esc(names[i].replace(/'/g, "''"))}'!$${a}:$${b}</definedName>`;
  }).join('');
  const ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files: Record<string, string> = {
    '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${ct}.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${titles ? `<definedNames>${titles}</definedNames>` : ''}<calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLE_XML,
  };
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(s); });
  // `new Uint8Array` keeps fflate's realm check happy in every environment.
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, new Uint8Array(strToU8(v))])));
}
