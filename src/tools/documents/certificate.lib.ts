/**
 * Certificate maker: our own page designs, text that shrinks to fit, a number
 * series and one certificate per person from a pasted list. Pure.
 */
import { formatTanggal } from './doc-common.lib';
import { parseTable } from './table-paste.lib';
import {
  PT_MM, circlePath, fitBlock, fitSize, leafPath, linePath, mix, polyPath, rectPath, starPath,
  type ArtFont, type ArtMeasure, type ArtOp, type ArtPage,
} from './art.lib';
import type { Lang } from '@/i18n/config';

export const TEMPLATES = ['classic', 'guilloche', 'ribbon', 'side', 'kawung', 'minimal'] as const;
export type Template = (typeof TEMPLATES)[number];
export interface Signer { name: string; role: string; signature?: string }
export interface Certificate {
  template: Template; portrait: boolean; color: string; accent: string;
  title: string; subtitle: string; given: string; body: string;
  number: string; start: number; place: string; date: string;
  org: string; logo?: string; signers: Signer[];
}
export interface Person { name: string; fields: Record<string, string> }
export const MAX_PEOPLE = 500;

export function defaultCertificate(lang: Lang, date: string): Certificate {
  const id = lang === 'id';
  return {
    template: 'classic', portrait: false, color: '#1e3a5f', accent: '#b8893b',
    title: id ? 'SERTIFIKAT' : 'CERTIFICATE', subtitle: id ? 'Penghargaan' : 'of Achievement',
    given: id ? 'Diberikan kepada' : 'This certificate is presented to',
    body: id ? 'atas partisipasinya sebagai peserta “Pelatihan Contoh” dan telah menyelesaikan seluruh rangkaian kegiatannya.' : 'for taking part in the “Sample Workshop” and completing all of its sessions.',
    number: '{n:3}/SERT/{roman}/{year}', start: 1, place: id ? 'Jakarta' : '', date,
    org: id ? 'Nama Lembaga Anda' : 'Your Organisation',
    signers: [{ name: id ? 'Nama Penanda Tangan' : 'Signer Name', role: id ? 'Ketua Panitia' : 'Chairperson' }],
  };
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
/** "{n:3}/SERT/{roman}/{year}" → "007/SERT/VIII/2027". The month and year come from the certificate date. */
export function certificateNumber(pattern: string, n: number, iso: string): string {
  const [y = '', mo = ''] = /^\d{4}-\d{2}/.test(iso) ? iso.split('-') : [];
  return pattern.replace(/\{(n|roman|month|year)(?::(\d))?\}/gi, (_, k: string, pad?: string) => {
    switch (k.toLowerCase()) {
      case 'n': return String(n).padStart(Number(pad ?? 0), '0');
      case 'roman': return ROMAN[Number(mo) - 1] ?? '';
      case 'month': return mo;
      default: return y;
    }
  });
}

const NAME_HEAD = /^(nama( lengkap| peserta| siswa)?|name|full name|participant|student|peserta)$/i;

/** One name per line, or a table (from a spreadsheet or CSV) whose title row has a name column. */
export function readPeople(text: string): { people: Person[]; columns: string[] } {
  const rows = parseTable(text), head = rows[0] ?? [];
  const at = head.findIndex(h => NAME_HEAD.test(h));
  if (at < 0) {
    // Without a title row only tabs separate columns: "Contoh, S.Kom." is one name.
    const people = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.split('\t')[0].trim()).filter(Boolean).map(name => ({ name, fields: {} }));
    return { people: people.slice(0, MAX_PEOPLE), columns: [] };
  }
  const columns = head.map(h => h.toLowerCase());
  const people = rows.slice(1).filter(r => r[at]).map(r => ({ name: r[at], fields: Object.fromEntries(columns.map((c, i) => [c, r[i] ?? '']).filter(([c]) => c)) }));
  return { people: people.slice(0, MAX_PEOPLE), columns: columns.filter(Boolean) };
}

/** Put a person's columns into "{column}" marks. */
export const fillText = (s: string, p: Person) => s.replace(/\{([^{}]+)\}/g, (all, k: string) => {
  const key = k.trim().toLowerCase();
  return p.fields[key] ?? (key === 'name' || key === 'nama' ? p.name : all);
});

export function fileNames(names: string[], ext = 'pdf', fallback = 'certificate'): string[] {
  const digits = Math.max(3, String(names.length).length);
  return names.map((n, i) => `${String(i + 1).padStart(digits, '0')}-${n.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || fallback}.${ext}`);
}

// ---------------------------------------------------------------- designs

interface Design { ops: ArtOp[]; box: { x: number; y: number; w: number; h: number }; align: 'left' | 'center'; font: 'serif' | 'sans'; medal?: { x: number; y: number; r: number } }
type Draw = (w: number, h: number, c: string, a: string) => Design;
const path = (d: string, o: Partial<Extract<ArtOp, { kind: 'path' }>>): ArtOp => ({ kind: 'path', d, ...o });

/** Mirror a corner drawing into all four corners. */
const corners = (w: number, h: number, f: (x: (v: number) => number, y: (v: number) => number, fx: number, fy: number) => ArtOp[]) =>
  [[1, 1], [-1, 1], [1, -1], [-1, -1]].flatMap(([fx, fy]) => f(v => (fx > 0 ? v : w - v), v => (fy > 0 ? v : h - v), fx, fy));

const wave = (y0: number, w: number, f: (t: number) => number, step = 1.2) => {
  const n = Math.ceil(w / step);
  return Array.from({ length: n + 1 }, (_, i): [number, number] => [(i * w) / n, y0 + f(i / n)]);
};

const DESIGNS: Record<Template, Draw> = {
  classic: (w, h, c, a) => ({
    ops: [
      path(rectPath(0, 0, w, h), { fill: '#fffdf7' }),
      path(rectPath(8, 8, w - 16, h - 16), { stroke: c, lineWidth: 2 }),
      path(rectPath(12, 12, w - 24, h - 24), { stroke: a, lineWidth: 0.5 }),
      ...corners(w, h, (x, y, fx, fy) => [
        path(polyPath([[x(8), y(8)], [x(34), y(8)], [x(8), y(34)]]), { fill: c }),
        path(polyPath([[x(12), y(37)], [x(37), y(12)]], false), { stroke: a, lineWidth: 1 }),
        ...[0, 1, 2].map(i => path(leafPath(x(13), y(13), 13 - i, 2.6, Math.atan2(fy, fx) + (i - 1) * 0.5 * fx * fy), { fill: a })),
      ]),
    ],
    box: { x: 34, y: 26, w: w - 68, h: h - 48 }, align: 'center', font: 'serif',
  }),
  guilloche: (w, h, c, a) => {
    const ops: ArtOp[] = [path(rectPath(0, 0, w, h), { fill: mix(c, '#ffffff', 0.95) })];
    const band = (len: number, at: (u: number, v: number) => [number, number], waves: number) => {
      for (let k = 0; k < 8; k++) ops.push(path(polyPath(wave(0, len, t => 5.5 * Math.sin(t * Math.PI * 2 * waves + (k * Math.PI) / 4) * (0.45 + 0.55 * Math.abs(Math.sin(t * Math.PI * waves))), 1).map(([u, v]) => at(u, v)), false), { stroke: k % 2 ? c : a, lineWidth: 0.16 }));
    };
    const L = w - 30, V = h - 30, nx = Math.round(L / 26), ny = Math.round(V / 26);
    band(L, (u, v) => [15 + u, 15 + v], nx); band(L, (u, v) => [15 + u, h - 15 + v], nx);
    band(V, (u, v) => [15 + v, 15 + u], ny); band(V, (u, v) => [w - 15 + v, 15 + u], ny);
    ops.push(...corners(w, h, (x, y) => [
      path(circlePath(x(15), y(15), 9), { fill: '#ffffff', stroke: c, lineWidth: 0.4 }),
      ...Array.from({ length: 9 }, (_, i) => path(circlePath(x(15) + 3.4 * Math.cos((i * 2 * Math.PI) / 9), y(15) + 3.4 * Math.sin((i * 2 * Math.PI) / 9), 4.4), { stroke: i % 2 ? a : c, lineWidth: 0.2 })),
    ]));
    ops.push(path(rectPath(23, 23, w - 46, h - 46), { fill: '#ffffff', stroke: c, lineWidth: 0.6 }));
    return { ops, box: { x: 34, y: 30, w: w - 68, h: h - 58 }, align: 'center', font: 'serif' };
  },
  ribbon: (w, h, c, a) => {
    const top = (y: number, amp: number, ph: number) => polyPath([[0, 0], ...wave(y, w, t => amp * Math.sin(t * Math.PI * 1.6 + ph)), [w, 0]]);
    const bottom = (y: number, amp: number, ph: number) => polyPath([[0, h], ...wave(h - y, w, t => amp * Math.sin(t * Math.PI * 1.6 + ph)), [w, h]]);
    return {
      ops: [
        path(rectPath(0, 0, w, h), { fill: '#ffffff' }),
        path(top(19, 7, 0.4), { fill: mix(a, '#ffffff', 0.35) }), path(top(15, 7, 0.9), { fill: a }), path(top(12, 6, 1.2), { fill: c }),
        path(bottom(19, 7, 3.6), { fill: mix(a, '#ffffff', 0.35) }), path(bottom(15, 7, 4.1), { fill: a }), path(bottom(12, 6, 4.4), { fill: c }),
      ],
      box: { x: 26, y: 33, w: w - 52, h: h - 62 }, align: 'center', font: 'sans', medal: { x: w - 36, y: 46, r: 13 },
    };
  },
  side: (w, h, c, a) => {
    const s = w > h ? 62 : 42;
    return {
      ops: [
        path(rectPath(0, 0, w, h), { fill: '#ffffff' }),
        path(polyPath([[0, 0], [s, 0], [s * 0.55, h], [0, h]]), { fill: c }),
        path(polyPath([[s, 0], [s + 6, 0], [s * 0.55 + 6, h], [s * 0.55, h]]), { fill: a }),
        ...Array.from({ length: 7 }, (_, i) => path(linePath(0, h * 0.35 + i * 9, s * (0.8 - i * 0.04), h * 0.2 + i * 9), { stroke: mix(c, '#ffffff', 0.3), lineWidth: 0.5 })),
        path(polyPath([[w, h], [w - 46, h], [w, h - 32]]), { fill: mix(a, '#ffffff', 0.55) }),
        path(polyPath([[w, h], [w - 28, h], [w, h - 20]]), { fill: c }),
      ],
      box: { x: s + 16, y: 22, w: w - s - 36, h: h - 40 }, align: 'left', font: 'sans', medal: { x: s * 0.4, y: h * 0.75, r: Math.min(13, s * 0.24) },
    };
  },
  // Kawung: the traditional batik motif of four ovals around a point, drawn from scratch.
  kawung: (w, h, c, a) => {
    const ops: ArtOp[] = [path(rectPath(0, 0, w, h), { fill: '#fffaf0' })], band = 20;
    for (const y0 of [0, h - band]) {
      ops.push(path(rectPath(0, y0, w, band), { fill: c }));
      const n = Math.round(w / 10), s = w / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
        const cx = (i + 0.5) * s, cy = y0 + 5 + j * 10;
        for (let k = 0; k < 4; k++) {
          const t = Math.PI / 4 + (k * Math.PI) / 2;
          ops.push(path(leafPath(cx + 0.7 * Math.cos(t), cy + 0.7 * Math.sin(t), s * 0.6, 2.2, t), { fill: mix(a, '#ffffff', 0.35) }));
        }
        ops.push(path(circlePath(cx, cy, 0.5), { fill: a }));
      }
    }
    for (const y of [band + 1.6, h - band - 1.6]) ops.push(path(linePath(0, y, w, y), { stroke: a, lineWidth: 1 }));
    return { ops, box: { x: 28, y: band + 9, w: w - 56, h: h - 2 * band - 18 }, align: 'center', font: 'serif' };
  },
  minimal: (w, h, c, a) => ({
    ops: [
      path(rectPath(0, 0, w, h), { fill: '#ffffff' }), path(rectPath(0, 0, w, 4), { fill: c }), path(rectPath(0, h - 4, w, 4), { fill: a }),
      path(rectPath(12, 14, w - 24, h - 28), { stroke: mix(c, '#ffffff', 0.7), lineWidth: 0.3 }),
    ],
    box: { x: 26, y: 24, w: w - 52, h: h - 46 }, align: 'center', font: 'sans',
  }),
};

function medal({ x, y, r }: { x: number; y: number; r: number }, c: string, a: string): ArtOp[] {
  return [
    path(polyPath([[x - r * 0.6, y], [x - r * 0.9, y + r * 1.9], [x - r * 0.35, y + r * 1.55], [x, y + r * 1.9], [x, y]]), { fill: mix(a, '#000000', 0.25) }),
    path(polyPath([[x + r * 0.6, y], [x + r * 0.9, y + r * 1.9], [x + r * 0.35, y + r * 1.55], [x, y + r * 1.9], [x, y]]), { fill: mix(a, '#000000', 0.4) }),
    path(starPath(x, y, r, r * 0.88, 24), { fill: a }), path(circlePath(x, y, r * 0.72), { fill: '#ffffff' }),
    path(circlePath(x, y, r * 0.64), { stroke: a, lineWidth: 0.4 }), path(starPath(x, y, r * 0.45, r * 0.19, 5), { fill: c }),
  ];
}

const INK = '#222222';

/** Lay out one certificate. `cut` means the wording doesn't fit even at the smallest size. */
export function certificatePage(c: Certificate, person: Person, n: number, m: ArtMeasure, lang: Lang): { page: ArtPage; cut: boolean } {
  const [w, h] = c.portrait ? [210, 297] : [297, 210];
  const d = DESIGNS[c.template](w, h, c.color, c.accent), { box } = d, serif = d.font === 'serif';
  const F: Record<'reg' | 'bold' | 'ital' | 'name', ArtFont> = serif ? { reg: 'serif', bold: 'serifBold', ital: 'serifItalic', name: 'serifBoldItalic' } : { reg: 'sans', bold: 'sansBold', ital: 'sansItalic', name: 'sansBold' };
  const x = d.align === 'left' ? box.x : box.x + box.w / 2;
  const t = (s: string) => fillText(s, person).trim();
  const ops = [...d.ops, ...(d.medal ? medal(d.medal, c.color, c.accent) : [])];

  // Signatures and date sit at the bottom of the box.
  const signers = c.signers.filter(s => s.name.trim() || s.role.trim() || s.signature).slice(0, 3);
  const where = [c.place.trim(), formatTanggal(c.date, lang)].filter(Boolean).join(', ');
  const signH = (signers.length ? 32 : 0) + (where ? 7 : 0), signTop = box.y + box.h - signH;
  if (where) ops.push({ kind: 'text', x: signers.length && d.align === 'center' ? box.x + box.w * (signers.length === 1 ? 0.5 : (signers.length - 0.5) / signers.length) : x, y: signTop + 4, text: where, size: fitSize(where, signers.length > 1 ? box.w / signers.length : box.w, 11, 6, F.reg, m), font: F.reg, color: INK, align: d.align });
  signers.forEach((s, i) => {
    const slot = Math.min(80, box.w / signers.length), sx = d.align === 'left' ? box.x + (i * box.w) / signers.length + slot / 2 : box.x + (box.w * (i + 0.5)) / signers.length;
    const y = box.y + box.h - 32, half = Math.min(32, slot / 2 - 3);
    if (s.signature) ops.push({ kind: 'image', x: sx - 22, y: y + 1, w: 44, h: 18, src: s.signature });
    ops.push(path(linePath(sx - half, y + 20.5, sx + half, y + 20.5), { stroke: INK, lineWidth: 0.25 }));
    const line = (s1: string, dy: number, size: number, font: ArtFont) => { if (s1.trim()) ops.push({ kind: 'text', x: sx, y: y + dy, text: s1.trim(), size: fitSize(s1.trim(), slot - 4, size, 5, font, m), font, color: INK, align: 'center' }); };
    line(s.name, 25.5, 11.5, F.bold); line(s.role, 30, 10, F.reg);
  });

  // The rest is stacked in the space above and centred in it.
  const room = signTop - box.y - 3;
  type Row = { h: number; draw: (y: number) => ArtOp[] };
  let cut = false, rows: Row[] = [], total = 0;
  const number = certificateNumber(c.number, n, c.date).trim(), org = t(c.org), title = t(c.title), subtitle = t(c.subtitle), given = t(c.given), body = t(c.body), name = person.name.trim();
  for (let k = 1.36; k > 0.3; k -= 0.04) {
    rows = [];
    const one = (s: string, size: number, min: number, font: ArtFont, color: string, gap: number, width = box.w) => {
      if (!s) return;
      const z = fitSize(s, width, size * k, min, font, m);
      if (m(s, z, font) > width + 0.01) cut = true;
      const lh = z * PT_MM * 1.12;
      rows.push({ h: lh + gap * k, draw: y => [{ kind: 'text', x, y: y + lh * 0.82, text: s, size: z, font, color, align: d.align }] });
    };
    cut = false;
    const clear = d.medal && d.align === 'center' ? box.w - 40 : box.w;
    if (c.logo) { const s = 19 * k; rows.push({ h: s + 2.5 * k, draw: y => [{ kind: 'image', x: d.align === 'left' ? x : x - s, y, w: s * (d.align === 'left' ? 1 : 2), h: s, src: c.logo! }] }); }
    one(org, 13, 6, F.reg, INK, 3, clear);
    one(title, 40, 12, F.bold, c.color, 0.5, clear);
    one(subtitle, 18, 7, F.ital, c.accent, 1.5, clear);
    one(number, 11, 6, F.reg, INK, 5, clear);
    one(given, 13, 6, F.reg, INK, 2.5);
    one(name, 32, 8, F.name, c.color, 2.5);
    if (name) rows.push({ h: 4 * k, draw: y => [path(d.align === 'left' ? linePath(x, y, x + 60, y) : linePath(x - 45, y, x + 45, y), { stroke: c.accent, lineWidth: 0.6 })] });
    const used = rows.reduce((s, r) => s + r.h, 0);
    if (body) {
      const width = d.align === 'left' ? box.w : Math.min(box.w, 190), b = fitBlock(body, width, Math.max(5, room - used), 13.5 * k, Math.max(6, 13.5 * k), F.reg, m, 1.4);
      if (b.cut) cut = true;
      rows.push({ h: b.height, draw: y => b.lines.map((text, i): ArtOp => ({ kind: 'text', x, y: y + i * b.lineHeight + b.lineHeight * 0.72, text, size: b.size, font: F.reg, color: INK, align: d.align })) });
    }
    total = rows.reduce((s, r) => s + r.h, 0);
    if (total <= room && !cut) break;
  }
  let y = box.y + Math.max(0, (room - total) * 0.4);
  for (const r of rows) { ops.push(...r.draw(y)); y += r.h; }
  return { page: { w, h, ops }, cut: cut || total > room + 0.01 };
}
