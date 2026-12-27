import { describe, it, expect } from 'vitest';
import { loadMeasure } from './art.lib';
import { formatHariTanggal } from './doc-common.lib';
import { DESIGNS, KINDS, SIZES, defaultInvitation, invitationMessage, invitationPage } from './invitation.lib';

const date = '2027-08-15';

it('writes the weekday', () => {
  expect(formatHariTanggal('2027-08-15', 'id')).toBe('Minggu, 15 Agustus 2027');
  expect(formatHariTanggal('2024-02-29', 'en')).toBe('Thursday, 29 February 2024');
  expect(formatHariTanggal('', 'id')).toBe('');
});

describe('invitation page', () => {
  it('fits every kind, design and size inside its frame', async () => {
    const m = await loadMeasure();
    for (const lang of ['en', 'id'] as const) for (const kind of KINDS) for (const design of DESIGNS) for (const size of Object.keys(SIZES) as (keyof typeof SIZES)[]) {
      const v = { ...defaultInvitation(kind, lang, date), design, size, place: 'Gedung Serbaguna Contoh', address: 'Jl. Contoh Raya No. 123, RT 01/RW 02, Kelurahan Contoh, Kota Contoh' };
      const { page, cut } = invitationPage(v, 'Bapak Tamu Undangan & Keluarga', m, lang), at = `${kind} ${design} ${size}`;
      expect(cut, at).toBe(false);
      expect(page.w / page.h, at).toBeCloseTo(SIZES[size][0] / SIZES[size][1], 3);
      for (const o of page.ops) if (o.kind === 'text') {
        const w = m(o.text, o.size, o.font);
        expect(o.x - w / 2, `${at} ${o.text}`).toBeGreaterThan(8);
        expect(o.x + w / 2, `${at} ${o.text}`).toBeLessThan(page.w - 8);
        expect(o.y, `${at} ${o.text}`).toBeGreaterThan(8);
        expect(o.y, `${at} ${o.text}`).toBeLessThan(page.h - 6);
      }
    }
  });
  it('leaves the guest line out when there is no guest', async () => {
    const m = await loadMeasure();
    const words = (g: string) => invitationPage(defaultInvitation('birthday', 'id', date), g, m, 'id').page.ops.flatMap(o => (o.kind === 'text' ? [o.text] : []));
    expect(words('')).not.toContain('Kepada Yth.');
    expect(words('Tamu Satu')).toEqual(expect.arrayContaining(['Kepada Yth.', 'Tamu Satu']));
  });
  it('reports text that cannot fit', async () => {
    const m = await loadMeasure();
    expect(invitationPage({ ...defaultInvitation('meeting', 'en', date), body: 'word '.repeat(2500) }, '', m, 'en').cut).toBe(true);
  });
});

it('writes a WhatsApp message with bold marks and no empty lines for empty fields', () => {
  const v = { ...defaultInvitation('birthday', 'id', date), names: 'Contoh', time: '10.00 WIB', place: 'Rumah Contoh', address: '', map: 'https://example.com/peta' };
  const s = invitationMessage(v, 'Tamu Satu', 'id');
  expect(s).toContain('Kepada Yth. *Tamu Satu*');
  expect(s).toContain('*Contoh*');
  expect(s).toContain('Hari/tanggal: Minggu, 15 Agustus 2027');
  expect(s).toContain('Tempat: Rumah Contoh');
  expect(s).toContain('https://example.com/peta');
  expect(s).not.toMatch(/\n{3,}/);
  expect(s).not.toMatch(/undefined|\*\*/);
});
