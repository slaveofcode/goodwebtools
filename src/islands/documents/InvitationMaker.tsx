import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileDown, FolderArchive, ImageDown, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { downloadService } from '@/services/download';
import { loadJson, saveJson, todayIso } from '@/tools/documents/doc-common.lib';
import { artPdf, artSvg, countImageText, isHex, loadMeasure, svgToPng, type ArtMeasure } from '@/tools/documents/art.lib';
import { splitNames } from '@/tools/documents/attendance.lib';
import { fileNames } from '@/tools/documents/certificate.lib';
import { DESIGNS, KINDS, SIZES, defaultInvitation, invitationMessage, invitationPage, type Design, type Invitation, type Kind, type Size } from '@/tools/documents/invitation.lib';
import { AreaField, Choice, ColorField, Section, SelectField, TextField, fmt, iconButton } from './DocFields';
import type { Lang } from '@/i18n/config';

const MAX_GUESTS = 200;
const PNG_WIDTH = 1080;

const en = {
  intro: 'Write the invitation, choose a design, and save it as a picture for WhatsApp or as a PDF to print. Add a guest list to put a name on every copy.',
  kind: 'Event', birthday: 'Birthday', wedding: 'Wedding', aqiqah: 'Aqiqah', tahlilan: 'Tahlilan / prayer', meeting: 'Meeting',
  look: 'Design', party: 'Balloons & bunting', floral: 'Flowers', stars: 'Star pattern arch', night: 'Night & lanterns', waves: 'Waves', formal: 'Formal', size: 'Size', post: 'Post 4:5', story: 'Status / story 9:16', a5: 'A5 print', square: 'Square', color: 'Main colour', accent: 'Accent colour',
  text: 'Text', opening: 'Opening line', heading: 'Heading', body: 'Invitation text', names: 'Main name', agenda: 'Agenda', detail: 'Line under the name', closing: 'Closing', host: 'From',
  when: 'Time and place', date: 'Date', time: 'Time', place: 'Place', address: 'Address', map: 'Map link (in the message only)',
  guests: 'Guest names (optional)', guestsLabel: 'Guests, one per line', guestsHint: 'Each guest gets their own copy, up to {n}. Leave empty for one general invitation.', guestLabel: 'Words above the guest’s name',
  preview: 'Preview', prev: 'Previous guest', next: 'Next guest', at: '{i} of {n}', png: 'Download PNG', share: 'Share picture', pdf: 'Download PDF', pdfAll: 'PDF for all {n}', zip: 'ZIP of {n} pictures', message: 'Message for WhatsApp', copy: 'Copy message',
  failed: 'The invitation could not be saved.', cut: 'There is too much text for this size. Shorten it or choose a taller size.', image: 'Letters outside the Latin alphabet (or emoji) are placed in the PDF as pictures.', working: 'Working…',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Tulis undangannya, pilih desain, lalu simpan sebagai gambar untuk WhatsApp atau PDF untuk dicetak. Tambahkan daftar tamu agar setiap undangan memuat namanya.',
    kind: 'Acara', birthday: 'Ulang tahun', wedding: 'Pernikahan', aqiqah: 'Aqiqah', tahlilan: 'Tahlilan', meeting: 'Rapat',
    look: 'Desain', party: 'Balon & bendera', floral: 'Bunga', stars: 'Gapura motif bintang', night: 'Malam & lentera', waves: 'Gelombang', formal: 'Resmi', size: 'Ukuran', post: 'Post 4:5', story: 'Status / story 9:16', a5: 'Cetak A5', square: 'Persegi', color: 'Warna utama', accent: 'Warna aksen',
    text: 'Teks', opening: 'Kalimat pembuka', heading: 'Judul', body: 'Isi undangan', names: 'Nama utama', agenda: 'Agenda', detail: 'Baris di bawah nama', closing: 'Penutup', host: 'Dari',
    when: 'Waktu dan tempat', date: 'Tanggal', time: 'Waktu', place: 'Tempat', address: 'Alamat', map: 'Link peta (hanya di pesan)',
    guests: 'Nama tamu (opsional)', guestsLabel: 'Tamu, satu per baris', guestsHint: 'Setiap tamu mendapat undangannya sendiri, maksimal {n}. Kosongkan untuk satu undangan umum.', guestLabel: 'Tulisan di atas nama tamu',
    preview: 'Pratinjau', prev: 'Tamu sebelumnya', next: 'Tamu berikutnya', at: '{i} dari {n}', png: 'Unduh PNG', share: 'Bagikan gambar', pdf: 'Unduh PDF', pdfAll: 'PDF untuk {n} tamu', zip: 'ZIP {n} gambar', message: 'Pesan untuk WhatsApp', copy: 'Salin pesan',
    failed: 'Undangan gagal disimpan.', cut: 'Teksnya terlalu banyak untuk ukuran ini. Persingkat atau pilih ukuran yang lebih tinggi.', image: 'Huruf non-Latin (atau emoji) dimasukkan ke PDF sebagai gambar.', working: 'Memproses…',
  },
};

const STORE = 'gwt:invitation-maker:v1';
interface Draft { kind: Kind; byKind: Partial<Record<Kind, Invitation>>; guests: string }
function restore(raw: unknown, lang: Lang, today: string): Draft {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Draft>, byKind: Draft['byKind'] = {};
  for (const k of KINDS) {
    const d = defaultInvitation(k, lang, today), v = s.byKind?.[k];
    if (!v || typeof v !== 'object') continue;
    const x = Object.fromEntries(Object.entries(d).map(([f, y]) => [f, typeof v[f as keyof Invitation] === 'string' ? v[f as keyof Invitation] : y])) as unknown as Invitation;
    byKind[k] = { ...x, kind: k, design: DESIGNS.includes(x.design) ? x.design : d.design, size: x.size in SIZES ? x.size : d.size, color: isHex(x.color) ? x.color : d.color, accent: isHex(x.accent) ? x.accent : d.accent };
  }
  const kind = KINDS.includes(s.kind as Kind) ? s.kind! : 'birthday';
  byKind[kind] ??= defaultInvitation(kind, lang, today);
  return { kind, byKind, guests: typeof s.guests === 'string' ? s.guests : '' };
}

export default function InvitationMaker({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [d, setD] = useState<Draft>(() => restore(null, lang, ''));
  const [loaded, setLoaded] = useState(false);
  const [measure, setMeasure] = useState<ArtMeasure | null>(null);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    setD(restore(loadJson(STORE), lang, todayIso())); setLoaded(true);
    try { setCanShare(!!navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] })); } catch { /* not supported */ }
    let live = true;
    void loadMeasure().then(m => { if (live) setMeasure(() => m); });
    return () => { live = false; };
  }, [lang]);
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => saveJson(STORE, d), 300);
    return () => clearTimeout(id);
  }, [d, loaded]);

  const v = d.byKind[d.kind]!;
  const set = (p: Partial<Invitation>) => { setError(''); setD(x => ({ ...x, byKind: { ...x.byKind, [x.kind]: { ...x.byKind[x.kind]!, ...p } } })); };
  // A new kind of event brings its own words and look, but keeps the time and place already typed.
  const switchKind = (kind: Kind) => { setError(''); setD(x => {
    const { date, time, place, address, map, size } = x.byKind[x.kind]!;
    return { ...x, kind, byKind: { ...x.byKind, [kind]: x.byKind[kind] ?? { ...defaultInvitation(kind, lang, date), time, place, address, map, size } } };
  }); };
  const guests = useMemo(() => splitNames(d.guests).slice(0, MAX_GUESTS), [d.guests]);
  const shown = Math.min(at, Math.max(0, guests.length - 1)), guest = guests[shown] ?? '';
  const current = useMemo(() => (measure ? invitationPage(v, guest, measure, lang) : null), [v, guest, measure, lang]);
  const svg = useMemo(() => (current && measure ? artSvg(current.page, measure) : ''), [current, measure]);
  const message = useMemo(() => invitationMessage(v, guest, lang), [v, guest, lang]);
  const base = lang === 'id' ? 'undangan' : 'invitation';

  const run = async (job: (m: ArtMeasure) => Promise<void>) => {
    if (!measure) return;
    setBusy(true); setError('');
    try { await job(measure); } catch (e) { if ((e as Error)?.name !== 'AbortError') setError(t.failed); } finally { setBusy(false); }
  };
  const ratio = SIZES[v.size][1] / SIZES[v.size][0];
  const picture = (m: ArtMeasure, g: string) => svgToPng(artSvg(invitationPage(v, g, m, lang).page, m), ratio, PNG_WIDTH);
  const png = () => run(async m => downloadService.download(await picture(m, guest), `${base}.png`));
  const share = () => run(async m => navigator.share({ files: [new File([await picture(m, guest)], `${base}.png`, { type: 'image/png' })], text: message }));
  const pdf = () => run(async m => {
    const pages = (guests.length ? guests : ['']).map(g => invitationPage(v, g, m, lang).page);
    await downloadService.download(new Blob([await artPdf(pages, v.heading) as BlobPart], { type: 'application/pdf' }), `${base}.pdf`);
  });
  const zip = () => run(async m => {
    const files = fileNames(guests, 'png', base), out: { blob: Blob; filename: string }[] = [];
    for (let i = 0; i < guests.length; i++) out.push({ blob: await picture(m, guests[i]), filename: files[i] });
    await downloadService.downloadZip(out, `${base}.zip`);
  });

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Choice label={t.kind} value={d.kind} onChange={switchKind} options={KINDS.map(k => [k, t[k]] as const)} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Section title={t.look}>
            <div className="grid grid-cols-2 gap-3">
              <SelectField label={t.look} value={v.design} onChange={(design: Design) => set({ design })} options={DESIGNS.map(x => [x, t[x]] as const)} />
              <SelectField label={t.size} value={v.size} onChange={(size: Size) => set({ size })} options={(['post', 'story', 'square', 'a5'] as const).map(x => [x, t[x]] as const)} />
              <ColorField label={t.color} value={v.color} onChange={color => set({ color })} />
              <ColorField label={t.accent} value={v.accent} onChange={accent => set({ accent })} />
            </div>
          </Section>
          <Section title={t.text}>
            <TextField label={v.kind === 'meeting' ? t.agenda : t.names} value={v.names} onChange={names => set({ names })} />
            <TextField label={t.detail} value={v.detail} onChange={detail => set({ detail })} />
            <TextField label={t.heading} value={v.heading} onChange={heading => set({ heading })} />
            <TextField label={t.opening} value={v.opening} onChange={opening => set({ opening })} />
            <AreaField label={t.body} value={v.body} onChange={body => set({ body })} />
            <AreaField label={t.closing} rows={2} value={v.closing} onChange={closing => set({ closing })} />
            <TextField label={t.host} value={v.host} onChange={host => set({ host })} />
          </Section>
          <Section title={t.when}>
            <div className="grid grid-cols-2 gap-3">
              <TextField label={t.date} type="date" value={v.date} onChange={date => set({ date })} />
              <TextField label={t.time} value={v.time} onChange={time => set({ time })} />
            </div>
            <TextField label={t.place} value={v.place} onChange={place => set({ place })} />
            <TextField label={t.address} value={v.address} onChange={address => set({ address })} />
            <TextField label={t.map} type="url" value={v.map} onChange={map => set({ map })} />
          </Section>
          <Section title={t.guests}>
            <AreaField label={t.guestsLabel} value={d.guests} rows={4} onChange={g => { setD(x => ({ ...x, guests: g })); setAt(0); }} hint={fmt(t.guestsHint, { n: MAX_GUESTS })} />
            <TextField label={t.guestLabel} value={v.guestLabel} onChange={guestLabel => set({ guestLabel })} />
          </Section>
        </div>
        <div className="min-w-0 space-y-3 lg:sticky lg:top-20 lg:self-start">
          <div className="flex min-h-9 items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wide">{t.preview}</h2>
            {guests.length > 0 && <div className="flex items-center gap-2 text-sm">
              <button type="button" className={iconButton} aria-label={t.prev} disabled={shown === 0} onClick={() => setAt(shown - 1)}><ChevronLeft className="h-4 w-4" /></button>
              <span data-testid="position" className="tabular-nums">{fmt(t.at, { i: shown + 1, n: guests.length })}</span>
              <button type="button" className={iconButton} aria-label={t.next} disabled={shown >= guests.length - 1} onClick={() => setAt(shown + 1)}><ChevronRight className="h-4 w-4" /></button>
            </div>}
          </div>
          <div className="mx-auto border-2 border-border bg-white shadow-brutal-sm [&>svg]:block" style={{ maxWidth: `min(100%, ${Math.round(620 / ratio)}px)` }} data-testid="invitation-preview" dangerouslySetInnerHTML={{ __html: svg }} />
          {current?.cut && <Alert variant="error">{t.cut}</Alert>}
          {current && countImageText([current.page]) > 0 && <p className="text-xs text-muted-foreground">{t.image}</p>}
          {error && <Alert variant="error">{error}</Alert>}
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void png()} disabled={busy || !measure}><ImageDown className="h-4 w-4" />{busy ? t.working : t.png}</Button>
            {canShare && <Button variant="secondary" onClick={() => void share()} disabled={busy || !measure}><Share2 className="h-4 w-4" />{t.share}</Button>}
            <Button variant="secondary" onClick={() => void pdf()} disabled={busy || !measure}><FileDown className="h-4 w-4" />{guests.length > 1 ? fmt(t.pdfAll, { n: guests.length }) : t.pdf}</Button>
            {guests.length > 1 && <Button variant="secondary" onClick={() => void zip()} disabled={busy || !measure}><FolderArchive className="h-4 w-4" />{fmt(t.zip, { n: guests.length })}</Button>}
          </div>
          <Section title={t.message} open={false}>
            <pre className="whitespace-pre-wrap break-words border-2 border-border bg-muted p-3 font-sans text-sm" data-testid="message">{message}</pre>
            <CopyButton value={message} label={t.copy} />
          </Section>
        </div>
      </div>
    </div>
  );
}
