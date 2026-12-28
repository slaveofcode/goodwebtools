/**
 * Invitation maker: wording for common Indonesian and general events, six own
 * designs drawn as vectors, and a layout that shrinks to fit. Pure.
 */
import {
  PT_MM, circlePath, fitBlock, fitSize, leafPath, linePath, mix, polyPath, rectPath, starPath,
  type ArtFont, type ArtMeasure, type ArtOp, type ArtPage,
} from './art.lib';
import { formatHariTanggal } from './doc-common.lib';
import type { Lang } from '@/i18n/config';

export const KINDS = ['birthday', 'wedding', 'aqiqah', 'tahlilan', 'meeting'] as const;
export type Kind = (typeof KINDS)[number];
export const DESIGNS = ['party', 'floral', 'stars', 'night', 'waves', 'formal'] as const;
export type Design = (typeof DESIGNS)[number];
/** Page sizes in mm; the width is always 148 mm so the text keeps one scale. */
export const SIZES = { story: [148, 263.11], post: [148, 185], a5: [148, 210], square: [148, 148] } as const;
export type Size = keyof typeof SIZES;

export interface Invitation {
  kind: Kind; design: Design; size: Size; color: string; accent: string;
  opening: string; heading: string; body: string; names: string; detail: string;
  date: string; time: string; place: string; address: string; map: string; closing: string; host: string; guestLabel: string;
}

type Words = Pick<Invitation, 'opening' | 'heading' | 'body' | 'names' | 'detail' | 'closing' | 'host'>;
const WORDS: Record<Lang, Record<Kind, Words>> = {
  en: {
    birthday: { opening: 'You’re invited to', heading: 'Birthday Party', body: 'Come and celebrate with us', names: 'Name', detail: 'is turning 7!', closing: 'We can’t wait to see you there.', host: '' },
    wedding: { opening: 'Together with their families', heading: 'Wedding Invitation', body: 'request the pleasure of your company at their wedding', names: 'Name & Name', detail: '', closing: 'Your presence and blessing mean the world to us.', host: '' },
    aqiqah: { opening: 'With gratitude to Allah for the birth of our child', heading: 'Aqiqah', body: 'we invite you to the aqiqah of', names: 'Child’s Name', detail: 'Son/daughter of Father & Mother', closing: 'Your presence and prayers are a gift to us.', host: 'The family' },
    tahlilan: { opening: 'Assalamu’alaikum warahmatullahi wabarakatuh', heading: 'Memorial Prayer (Tahlilan)', body: 'We invite you to join the prayers for the late', names: 'Name', detail: '', closing: 'Thank you for your presence and prayers.', host: 'The family' },
    meeting: { opening: 'Invitation', heading: 'Meeting', body: 'You are invited to attend a meeting to discuss:', names: 'Agenda of the meeting', detail: '', closing: 'Please arrive on time. Thank you.', host: 'The organiser' },
  },
  id: {
    birthday: { opening: 'Hai, kamu diundang ke', heading: 'Pesta Ulang Tahun', body: 'Yuk, rayakan bersama', names: 'Nama', detail: 'yang ke-7', closing: 'Kami tunggu kehadirannya, ya!', host: '' },
    wedding: { opening: 'Dengan memohon rahmat Tuhan Yang Maha Esa', heading: 'Undangan Pernikahan', body: 'kami mengundang Bapak/Ibu/Saudara/i untuk hadir di pernikahan', names: 'Nama & Nama', detail: '', closing: 'Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Anda berkenan hadir dan memberikan doa restu.', host: 'Keluarga kedua mempelai' },
    aqiqah: { opening: 'Assalamu’alaikum warahmatullahi wabarakatuh', heading: 'Tasyakuran Aqiqah', body: 'Dengan penuh rasa syukur atas kelahiran putra/putri kami, kami mengundang Bapak/Ibu/Saudara/i pada acara aqiqah', names: 'Nama Anak', detail: 'Putra/putri dari Ayah & Ibu', closing: 'Atas kehadiran dan doa restunya kami ucapkan terima kasih.', host: 'Keluarga besar' },
    tahlilan: { opening: 'Assalamu’alaikum warahmatullahi wabarakatuh', heading: 'Undangan Tahlilan', body: 'Kami mengharapkan kehadiran Bapak/Ibu/Saudara/i pada acara tahlil dan doa bersama untuk almarhum/almarhumah', names: 'Nama Lengkap', detail: 'Peringatan 40 hari', closing: 'Atas kehadiran dan doanya kami ucapkan terima kasih.', host: 'Keluarga almarhum/almarhumah' },
    meeting: { opening: 'Undangan', heading: 'Rapat', body: 'Mengharap kehadiran Bapak/Ibu/Saudara/i pada rapat dengan agenda:', names: 'Agenda Rapat', detail: '', closing: 'Mengingat pentingnya acara ini, mohon hadir tepat waktu. Terima kasih.', host: 'Panitia' },
  },
};
const LOOK: Record<Kind, [Design, string, string]> = {
  birthday: ['party', '#d6336c', '#f59f00'], wedding: ['floral', '#6b4f3a', '#b76e79'], aqiqah: ['stars', '#1f6f5c', '#d9a441'], tahlilan: ['night', '#12304a', '#d9b45b'], meeting: ['formal', '#1d4e89', '#e07a1f'],
};
/** Colours that suit a design when the user switches to it. */
export const kindLook = (k: Kind) => ({ design: LOOK[k][0], color: LOOK[k][1], accent: LOOK[k][2] });
export const defaultInvitation = (kind: Kind, lang: Lang, date: string): Invitation => ({
  kind, size: 'post', ...kindLook(kind), ...WORDS[lang][kind], date, time: lang === 'id' ? '10.00 WIB – selesai' : '10:00 AM', place: '', address: '', map: '', guestLabel: lang === 'id' ? 'Kepada Yth.' : 'Dear',
});
export const kindWords = (kind: Kind, lang: Lang): Words => WORDS[lang][kind];

// ---------------------------------------------------------------- designs

interface Art { ops: ArtOp[]; box: { x: number; y: number; w: number; h: number }; ink: string; strong: string; soft: string; serif: boolean }
const path = (d: string, o: Partial<Extract<ArtOp, { kind: 'path' }>>): ArtOp => ({ kind: 'path', d, ...o });
/** Small repeatable random numbers, so a design looks the same every time. */
function seeded(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

function flower(x: number, y: number, r: number, petal: string, heart: string, turn = 0, petals = 6): ArtOp[] {
  return [
    ...Array.from({ length: petals }, (_, i) => path(leafPath(x, y, r, r * 0.42, turn + (i * 2 * Math.PI) / petals), { fill: i % 2 ? petal : mix(petal, '#ffffff', 0.25) })),
    path(circlePath(x, y, r * 0.22), { fill: heart }),
  ];
}
/** A garland growing out of a corner: (fx, fy) point into the page. */
function garland(cx: number, cy: number, fx: number, fy: number, leaf: string, petal: string, heart: string): ArtOp[] {
  const ops: ArtOp[] = [], put = (u: number, v: number): [number, number] => [cx + fx * u, cy + fy * v], ang = (a: number) => Math.atan2(fy * Math.sin(a), fx * Math.cos(a));
  for (const flip of [false, true]) for (let i = 0; i < 9; i++) {
    const t = 12 + i * 6.2, sag = 7 + 5 * Math.sin(i * 0.7), [u, v] = flip ? [sag, t] : [t, sag], dir = flip ? Math.PI / 2 : 0;
    for (const s of [-0.75, 0.75]) ops.push(path(leafPath(...put(u, v), 9.5 - i * 0.65, 2.3 - i * 0.12, ang(dir + s)), { fill: i % 2 ? leaf : mix(leaf, '#ffffff', 0.3) }));
  }
  for (const [u, v, r, p] of [[11, 11, 11, petal], [26, 9, 7, mix(petal, '#ffffff', 0.35)], [9, 27, 7, mix(petal, '#ffffff', 0.35)], [40, 11, 4.5, petal], [11, 41, 4.5, petal]] as const) ops.push(...flower(...put(u, v), r, p, heart, u, 7));
  return ops;
}
/** Eight-pointed star: two squares turned against each other. */
const khatim = (x: number, y: number, r: number) => starPath(x, y, r, r * 0.765, 8, Math.PI / 8);

const ART: Record<Design, (w: number, h: number, c: string, a: string) => Art> = {
  party: (w, h, c, a) => {
    const rnd = seeded(7), tint = [c, a, mix(c, a, 0.5), mix(a, '#ffffff', 0.45), mix(c, '#ffffff', 0.4)];
    const ops: ArtOp[] = [path(rectPath(0, 0, w, h), { fill: mix(a, '#ffffff', 0.88) })];
    for (let i = 0; i < Math.round(h / 2.2); i++) {
      const x = rnd() * w, y = rnd() * h, s = 0.8 + rnd() * 1.4, col = tint[Math.floor(rnd() * tint.length)];
      if (x > 20 && x < w - 20 && y > 20 && y < h - 18) continue;
      ops.push(path(i % 3 ? circlePath(x, y, s * 0.7) : starPath(x, y, s * 1.4, s * 0.6, 5, rnd() * 6), { fill: col, opacity: 0.8 }));
    }
    const flags = 12, dip = (x: number) => 4 + 7 * Math.sin((x / w) * Math.PI);
    for (let i = 0; i < flags; i++) { const x = (i * w) / flags, x2 = ((i + 1) * w) / flags; ops.push(path(polyPath([[x + 0.6, dip(x)], [x2 - 0.6, dip(x2)], [(x + x2) / 2, (dip(x) + dip(x2)) / 2 + 11]]), { fill: tint[i % 3] })); }
    ops.push(path(polyPath(Array.from({ length: 25 }, (_, i): [number, number] => [(i * w) / 24, dip((i * w) / 24)]), false), { stroke: mix(c, '#000000', 0.3), lineWidth: 0.4 }));
    for (const [x, y, r, col] of [[9, h - 40, 8, c], [18, h - 28, 6.5, a], [w - 9, h - 42, 8, a], [w - 18, h - 29, 6.5, c]] as const) {
      ops.push(path(`M${x} ${y + r * 1.2}C${x - 3} ${y + r * 1.2 + 9} ${x + 3} ${y + r * 1.2 + 15} ${x} ${h}`, { stroke: mix(col, '#000000', 0.3), lineWidth: 0.3 }));
      ops.push(path(circlePath(x, y, r, r * 1.2), { fill: col }), path(polyPath([[x - 1.2, y + r * 1.32], [x + 1.2, y + r * 1.32], [x, y + r * 1.12]]), { fill: col }), path(circlePath(x - r * 0.35, y - r * 0.45, r * 0.16, r * 0.28), { fill: '#ffffff', opacity: 0.6 }));
    }
    return { ops, box: { x: 27, y: 27, w: w - 54, h: h - 41 }, ink: '#333333', strong: mix(c, '#000000', 0.12), soft: mix(a, '#000000', 0.4), serif: false };
  },
  floral: (w, h, c, a) => ({
    ops: [
      path(rectPath(0, 0, w, h), { fill: '#fffaf5' }), path(rectPath(9, 9, w - 18, h - 18), { stroke: mix(c, '#ffffff', 0.45), lineWidth: 0.4 }), path(rectPath(10.6, 10.6, w - 21.2, h - 21.2), { stroke: mix(c, '#ffffff', 0.65), lineWidth: 0.2 }),
      ...garland(0, 0, 1, 1, mix('#5f7f5a', c, 0.25), a, mix(a, '#5a3a00', 0.5)), ...garland(w, h, -1, -1, mix('#5f7f5a', c, 0.25), a, mix(a, '#5a3a00', 0.5)),
    ],
    box: { x: 25, y: h > 160 ? 30 : 24, w: w - 50, h: h - (h > 160 ? 58 : 46) }, ink: '#4a4038', strong: c, soft: mix(a, '#000000', 0.3), serif: true,
  }),
  stars: (w, h, c, a) => {
    const ops: ArtOp[] = [path(rectPath(0, 0, w, h), { fill: c })], s = w / 10, line = mix(a, c, 0.35);
    for (let y = 0; y <= Math.ceil(h / s); y++) for (let x = 0; x <= 10; x++) {
      ops.push(path(khatim(x * s, y * s, s * 0.47), { stroke: line, lineWidth: 0.25 }), path(starPath((x + 0.5) * s, (y + 0.5) * s, s * 0.36, s * 0.16, 4), { stroke: line, lineWidth: 0.2 }));
    }
    // The panel ends in a pointed arch.
    const x0 = 12, x1 = w - 12, top = 9, spring = 31, bot = h - 11, mid = w / 2;
    const arch = (g: number) => `M${x0 + g} ${bot - g}L${x0 + g} ${spring}C${x0 + g} ${spring - 12} ${mid - 22} ${top + 9 + g} ${mid} ${top + g}C${mid + 22} ${top + 9 + g} ${x1 - g} ${spring - 12} ${x1 - g} ${spring}L${x1 - g} ${bot - g}Z`;
    ops.push(path(arch(0), { fill: a }), path(arch(1), { fill: '#fffdf6' }), path(arch(3), { stroke: a, lineWidth: 0.35 }), path(khatim(mid, 25, 4.2), { fill: a }), path(khatim(mid, 25, 2.6), { fill: c }));
    return { ops, box: { x: 21, y: 32, w: w - 42, h: h - 50 }, ink: '#2f3a36', strong: c, soft: mix(a, '#000000', 0.35), serif: true };
  },
  night: (w, h, c, a) => {
    const rnd = seeded(23), ops: ArtOp[] = [], deep = mix(c, '#000000', 0.45);
    const bands = 24;
    for (let i = 0; i < bands; i++) ops.push(path(rectPath(0, (i * h) / bands, w, h / bands + 0.4), { fill: mix(deep, c, i / (bands - 1)) }));
    for (let i = 0; i < 130; i++) {
      const r = 0.2 + rnd() * 0.5, sx = rnd() * w, sy = rnd() * h * 0.9, o = 0.35 + rnd() * 0.5;
      // Keep the sky clear behind the text.
      if (sx < 18 || sx > w - 18 || sy < 32) ops.push(path(circlePath(sx, sy, r), { fill: '#ffffff', opacity: o }));
    }
    // Crescent: a circle with a bite taken by the sky.
    const mx = w - 26, my = 21;
    ops.push(path(circlePath(mx, my, 9), { fill: a }), path(circlePath(mx + 3.8, my - 2.2, 7.6), { fill: mix(deep, c, 0.08) }));
    for (const [x, len, k] of [[13, 17, 1], [26, 9, 0.7], [w - 11, 40, 0.75]] as const) {
      const y = len, l = 7 * k;
      ops.push(path(linePath(x, 0, x, y), { stroke: a, lineWidth: 0.3 }), path(polyPath([[x - l * 0.35, y], [x + l * 0.35, y], [x + l * 0.62, y + l * 0.45], [x + l * 0.62, y + l * 1.35], [x + l * 0.35, y + l * 1.8], [x - l * 0.35, y + l * 1.8], [x - l * 0.62, y + l * 1.35], [x - l * 0.62, y + l * 0.45]]), { fill: a }), path(leafPath(x, y + l * 1.45, l * 1.05, l * 0.3, -Math.PI / 2), { fill: '#fff6d8' }));
    }
    const hill = (base: number, amp: number, ph: number, col: string) => path(polyPath([[0, h], ...Array.from({ length: 31 }, (_, i): [number, number] => [(i * w) / 30, h - base - amp * Math.sin((i / 30) * Math.PI * 1.5 + ph)]), [w, h]]), { fill: col });
    ops.push(hill(9, 4, 0.4, mix(c, a, 0.2)), hill(6, 3, 2.1, mix(c, '#000000', 0.35)));
    return { ops, box: { x: 20, y: 34, w: w - 40, h: h - 52 }, ink: '#f4f1e6', strong: mix(a, '#ffffff', 0.15), soft: mix(a, '#ffffff', 0.45), serif: true };
  },
  waves: (w, h, c, a) => {
    const wv = (y: number, amp: number, ph: number, close: number): string => polyPath([[0, close], ...Array.from({ length: 41 }, (_, i): [number, number] => [(i * w) / 40, y + amp * Math.sin((i / 40) * Math.PI * 2 + ph)]), [w, close]]);
    return {
      ops: [
        path(rectPath(0, 0, w, h), { fill: '#ffffff' }), path(circlePath(w - 8, 6, 30), { fill: mix(a, '#ffffff', 0.7) }), path(circlePath(w - 2, 2, 20), { fill: mix(a, '#ffffff', 0.3) }), path(circlePath(6, 22, 6), { fill: mix(c, '#ffffff', 0.75) }),
        path(wv(h - 20, 4, 0.5, h), { fill: mix(c, '#ffffff', 0.7) }), path(wv(h - 14, 4, 2, h), { fill: mix(c, '#ffffff', 0.35) }), path(wv(h - 8, 3, 3.6, h), { fill: c }),
      ],
      box: { x: 20, y: 24, w: w - 40, h: h - 51 }, ink: '#333333', strong: mix(c, '#000000', 0.1), soft: mix(a, '#000000', 0.4), serif: false,
    };
  },
  formal: (w, h, c, a) => ({
    ops: [
      path(rectPath(0, 0, w, h), { fill: '#ffffff' }), path(rectPath(0, 0, w, 7), { fill: c }), path(rectPath(0, 7, w, 1.4), { fill: a }), path(rectPath(0, h - 7, w, 7), { fill: c }), path(rectPath(0, h - 8.4, w, 1.4), { fill: a }),
      ...[0, 1, 2, 3].map(i => path(polyPath([[w, 8.4 + i * 5], [w, 11 + i * 5], [w - 9 + i * 2, 8.4]]), { fill: mix(c, '#ffffff', 0.55 + i * 0.1) })),
    ],
    box: { x: 18, y: 18, w: w - 36, h: h - 35 }, ink: '#2b2b2b', strong: c, soft: mix(a, '#000000', 0.25), serif: false,
  }),
};

// ---------------------------------------------------------------- layout

const LABEL: Record<Lang, { date: string; time: string; place: string; map: string }> = {
  en: { date: 'Date', time: 'Time', place: 'Place', map: 'Map' },
  id: { date: 'Hari/tanggal', time: 'Waktu', place: 'Tempat', map: 'Peta' },
};

export function invitationPage(v: Invitation, guest: string, m: ArtMeasure, lang: Lang): { page: ArtPage; cut: boolean } {
  const [w, h] = SIZES[v.size], d = ART[v.design](w, h, v.color, v.accent), { box } = d, x = box.x + box.w / 2;
  const F: Record<'reg' | 'bold' | 'ital' | 'name', ArtFont> = d.serif ? { reg: 'serif', bold: 'serifBold', ital: 'serifItalic', name: 'serifBoldItalic' } : { reg: 'sans', bold: 'sansBold', ital: 'sansItalic', name: 'sansBold' };
  type Row = { h: number; gap: number; draw: (y: number) => ArtOp[] };
  let rows: Row[] = [], total = 0, cut = false;
  for (let k = 1.5; k > 0.32; k -= 0.04) {
    rows = []; cut = false;
    const put = (s: string, size: number, font: ArtFont, color: string, gap: number, lines = 9) => {
      const t = s.trim();
      if (!t) return;
      // Short texts stay on one line where they can; the rest wraps.
      // A long word shrinks the text instead of being split.
      const longest = t.split(/\s+/).reduce((a, b) => (m(b, 10, font) > m(a, 10, font) ? b : a));
      const top = size * k, z = fitSize(lines === 1 ? t : longest, box.w, top, Math.min(top, 7), font, m);
      const b = fitBlock(t, box.w, 1e4, z, Math.min(z, 5), font, m, 1.24);
      rows.push({ h: b.height, gap: gap * k, draw: y => b.lines.map((text, i): ArtOp => ({ kind: 'text', x, y: y + i * b.lineHeight + b.lineHeight * 0.76, text, size: b.size, font, color, align: 'center' })) });
      if (b.size < 4.5 || b.lines.some(l => m(l, b.size, font) > box.w + 0.01)) cut = true;
    };
    put(v.opening, 10.5, F.ital, d.ink, 1.6);
    put(v.heading, 25, F.bold, d.strong, 2.6, v.heading.length > 26 ? 9 : 1);
    put(v.body, 10.5, F.reg, d.ink, 2.2);
    put(v.names, v.kind === 'meeting' ? 17 : 27, F.name, d.strong, v.detail.trim() ? 1.2 : 2.6);
    put(v.detail, 12, F.ital, d.soft, 2.4);
    const facts = [formatHariTanggal(v.date, lang), v.time.trim(), v.place.trim()].filter(Boolean);
    if (facts.length) {
      rows.push({ h: 1.5 * k, gap: 2 * k, draw: y => [path(linePath(x - 22, y + 0.7, x - 3, y + 0.7), { stroke: d.soft, lineWidth: 0.35 }), path(linePath(x + 3, y + 0.7, x + 22, y + 0.7), { stroke: d.soft, lineWidth: 0.35 }), path(starPath(x, y + 0.7, 1.4, 0.7, 4), { fill: d.soft })] });
      put(facts[0], 12.5, F.bold, d.ink, 0.6);
      facts.slice(1).forEach(f => put(f, 12, f === v.place.trim() ? F.bold : F.reg, d.ink, 0.6));
      put(v.address, 10, F.reg, d.ink, 0.6);
      if (rows.length) rows[rows.length - 1].gap = 2.8 * k;
    }
    put(v.closing, 9.5, F.ital, d.ink, 2);
    put(v.host, 11, F.bold, d.strong, 1.5);
    if (guest.trim()) {
      const g = guest.trim(), z = fitSize(g, box.w - 10, 13 * k, 6, F.bold, m), lh = z * PT_MM * 1.25, lab = 8.5 * k, lbh = lab * PT_MM * 1.3, hh = lh + (v.guestLabel.trim() ? lbh : 0) + 3 * k;
      const bw = Math.min(box.w, Math.max(m(g, z, F.bold) + 12, 50));
      if (m(g, z, F.bold) > box.w) cut = true;
      rows.push({ h: hh, gap: 0, draw: y => [
        path(rectPath(x - bw / 2, y, bw, hh), { fill: v.design === 'night' ? mix(v.color, '#000000', 0.25) : '#ffffff', stroke: d.soft, lineWidth: 0.35 }),
        ...(v.guestLabel.trim() ? [{ kind: 'text', x, y: y + 1.2 * k + lbh * 0.75, text: v.guestLabel.trim(), size: Math.min(lab, fitSize(v.guestLabel.trim(), box.w - 6, lab, 4, F.reg, m)), font: F.reg, color: d.ink, align: 'center' } as ArtOp] : []),
        { kind: 'text', x, y: y + hh - 1.8 * k - lh * 0.2, text: g, size: z, font: F.bold, color: d.ink, align: 'center' },
      ] });
    }
    total = rows.reduce((s, r, i) => s + r.h + (i < rows.length - 1 ? r.gap : 0), 0);
    if (total <= box.h && !cut) break;
  }
  // Spread what is left between the rows, but not so much that the text falls apart.
  const spare = Math.max(0, box.h - total), extra = Math.min(spare / Math.max(1, rows.length + 1), 3.2);
  let y = box.y + Math.max(0, (spare - extra * (rows.length - 1)) / 2);
  const ops = [...d.ops];
  for (const r of rows) { ops.push(...r.draw(y)); y += r.h + r.gap + extra; }
  return { page: { w, h, ops }, cut: cut || total > box.h + 0.01 };
}

/** The same invitation as text for WhatsApp (*bold*). */
export function invitationMessage(v: Invitation, guest: string, lang: Lang): string {
  const L = LABEL[lang], b = (s: string) => (s.trim() ? `*${s.trim()}*` : '');
  const facts = [[L.date, formatHariTanggal(v.date, lang)], [L.time, v.time], [L.place, [v.place, v.address].map(s => s.trim()).filter(Boolean).join(', ')], [L.map, v.map]].filter(([, x]) => x.trim()).map(([k, x]) => `${k}: ${x.trim()}`);
  const join = (...s: string[]) => s.map(x => x.trim()).filter(Boolean).join('\n');
  return [guest.trim() ? `${v.guestLabel.trim()} ${b(guest)}`.trim() : '', join(v.opening, b(v.heading)), join(v.body, b(v.names), v.detail), facts.join('\n'), v.closing.trim(), v.host.trim()].filter(Boolean).join('\n\n');
}
