import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import {
  TEMPLATES, getTemplate, defaultValues, buildLetter, letterToText, layoutSurat, suratPdf, suratDocx,
  hariTanggal, addDays, parseBodyLine, type Letter,
} from './surat.lib';

const measure = (s: string, sizePt: number) => s.length * sizePt * 0.17;

describe('dates', () => {
  it('names the Indonesian weekday', () => {
    expect(hariTanggal('2027-01-04')).toBe('Senin, 4 Januari 2027');
    expect(hariTanggal('2027-08-17')).toBe('Selasa, 17 Agustus 2027');
  });
  it('adds calendar days or working days', () => {
    expect(addDays('2027-01-29', 3)).toBe('2027-02-01');
    // Friday + 2 working days → Tuesday (the weekend is skipped).
    expect(addDays('2027-01-01', 2, true)).toBe('2027-01-05');
  });
});

describe('templates', () => {
  it('has the seven letters', () => {
    expect(TEMPLATES.map(t => t.id)).toEqual(['izin-kerja', 'izin-sekolah', 'kuasa', 'pernyataan', 'domisili', 'resign', 'cuti']);
    for (const t of TEMPLATES) {
      expect(t.name.en && t.name.id).toBeTruthy();
      for (const f of t.fields) expect(f.label.en && f.label.id).toBeTruthy();
    }
  });

  it('only kuasa and pernyataan offer a meterai box', () => {
    expect(TEMPLATES.filter(t => t.meterai).map(t => t.id)).toEqual(['kuasa', 'pernyataan']);
  });

  it('every template builds a letter from its defaults without placeholders like undefined', () => {
    for (const t of TEMPLATES) {
      const l = buildLetter(t.id, { ...defaultValues(t.id), tanggal: '2027-01-04', kota: 'Bandung' });
      const text = letterToText(l);
      expect(text).not.toMatch(/undefined|null|NaN/);
      expect(text).toContain('Bandung, 4 Januari 2027');
      expect(l.signers.some(s => s.main)).toBe(true);
    }
  });

  it('izin tidak masuk kerja spells the period and the reason', () => {
    const l = buildLetter('izin-kerja', {
      ...defaultValues('izin-kerja'), nama: 'Budi Santoso', jabatan: 'Staf Keuangan', perusahaan: 'PT Maju Jaya',
      mulai: '2027-01-04', hari: '2', alasan: 'sedang sakit', kota: 'Jakarta', tanggal: '2027-01-04',
    });
    expect(l.body).toContain('Nama : Budi Santoso');
    expect(l.body).toContain('selama 2 (dua) hari kerja, mulai Senin, 4 Januari 2027 sampai dengan Selasa, 5 Januari 2027');
    expect(l.body).toContain('karena sedang sakit');
    expect(l.datePosition).toBe('top');
    expect(l.signers[0].name).toBe('Budi Santoso');
  });

  it('leaves out optional lines instead of leaving blank gaps', () => {
    const kerja = buildLetter('izin-kerja', { ...defaultValues('izin-kerja'), lampiran: '' });
    expect(kerja.body).not.toMatch(/\n\n\n/);
    expect(kerja.body).not.toContain('lampirkan');
    expect(buildLetter('izin-kerja', { ...defaultValues('izin-kerja'), lampiran: 'surat dokter' }).body).toContain('saya lampirkan surat dokter.');
    const cuti = buildLetter('cuti', { ...defaultValues('cuti'), gaya: 'asn', pangkat: '' });
    expect(cuti.body).not.toMatch(/\n\n\n/);
    expect(cuti.body).toMatch(/NIP : .*\nJabatan :/);
  });

  it('a one-day leave names the day', () => {
    const l = buildLetter('izin-kerja', { ...defaultValues('izin-kerja'), mulai: '2027-01-04', hari: '1' });
    expect(l.body).toContain('pada hari Senin, 4 Januari 2027');
  });

  it('surat kuasa has a title and two signers, the giver with the meterai', () => {
    const l = buildLetter('kuasa', { ...defaultValues('kuasa'), pemberiNama: 'Andi', penerimaNama: 'Rina', keperluan: 'mengambil BPKB di kantor leasing' });
    expect(l.title).toBe('SURAT KUASA');
    expect(l.datePosition).toBe('bottom');
    expect(l.signers.map(s => s.role)).toEqual(['Penerima Kuasa,', 'Pemberi Kuasa,']);
    expect(l.signers.find(s => s.main)?.name).toBe('Andi');
    expect(l.signers.find(s => s.main)?.meterai).toBe(true);
    expect(l.body).toContain('mengambil BPKB di kantor leasing');
  });

  it('the ASN leave style adds the NIP', () => {
    const l = buildLetter('cuti', { ...defaultValues('cuti'), gaya: 'asn', nama: 'Dewi', nip: '198701012010012001', jenis: 'Cuti Tahunan' });
    expect(l.body).toContain('NIP : 198701012010012001');
    expect(l.signers[0].sub).toBe('NIP. 198701012010012001');
    expect(l.body).toContain('Perihal : Permohonan Cuti Tahunan');
  });

  it('unknown template ids fall back to the first template', () => {
    expect(getTemplate('nope').id).toBe('izin-kerja');
  });
});

describe('body lines', () => {
  it('detects "key : value" rows', () => {
    expect(parseBodyLine('Nama : Budi')).toEqual({ kind: 'kv', key: 'Nama', value: 'Budi' });
    expect(parseBodyLine('Tempat/Tgl. Lahir : Bandung, 1 Mei 1990')).toEqual({ kind: 'kv', key: 'Tempat/Tgl. Lahir', value: 'Bandung, 1 Mei 1990' });
    expect(parseBodyLine('Perihal : Izin')).toEqual({ kind: 'kv', key: 'Perihal', value: 'Izin', flush: true });
    expect(parseBodyLine('')).toEqual({ kind: 'blank' });
    expect(parseBodyLine('Dengan hormat,')).toEqual({ kind: 'text', text: 'Dengan hormat,' });
  });
});

const letter: Letter = buildLetter('pernyataan', {
  ...defaultValues('pernyataan'), nama: 'Budi Santoso', nik: '3174010101900001', isi: 'saya belum pernah menikah.', kota: 'Jakarta', tanggal: '2027-01-04',
});

describe('layoutSurat', () => {
  it('fits on A4 and breaks long letters into pages', () => {
    const short = layoutSurat(letter, measure, { meterai: true });
    expect(short).toHaveLength(1);
    const long = layoutSurat({ ...letter, body: Array.from({ length: 80 }, (_, i) => `Baris ke-${i}`).join('\n') }, measure, { meterai: false });
    expect(long.length).toBeGreaterThan(1);
    for (const page of long) for (const o of page) if (o.kind === 'text') expect(o.y).toBeLessThan(297 - 15);
  });
  it('draws the meterai box only when enabled', () => {
    const has = (m: boolean) => layoutSurat(letter, measure, { meterai: m }).flat().some(o => o.kind === 'text' && o.text === 'METERAI');
    expect(has(true)).toBe(true);
    expect(has(false)).toBe(false);
  });
});

describe('exports', () => {
  it('PDF has selectable text', async () => {
    const bytes = await suratPdf(letter, { meterai: true });
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await pdfjs.getDocument({ data: bytes }).promise;
    const text = (await (await pdf.getPage(1)).getTextContent()).items.map(i => ('str' in i ? i.str : '')).join(' ');
    expect(text).toContain('SURAT PERNYATAAN');
    expect(text).toContain('Budi Santoso');
    expect(text).toContain('belum pernah menikah');
  });

  it('DOCX is a Word document with the letter text', async () => {
    const blob = await suratDocx(letter, { meterai: true });
    const zip = await JSZip.loadAsync(new Uint8Array(await blob.arrayBuffer()));
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('SURAT PERNYATAAN');
    expect(xml).toContain('Budi Santoso');
    expect(xml).toContain('METERAI');
  });
});
