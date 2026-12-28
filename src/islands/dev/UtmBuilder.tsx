import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Plus, QrCode, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { TextArea } from '@/components/ui/TextArea';
import { Modal } from '@/components/ui/Modal';
import { downloadService } from '@/services/download';
import { useStored } from '@/hooks/useStored';
import { buildAll, readUtm, toCsv, CHANNELS, MAX_ROWS, UTM_KEYS, type Channel, type TidyOptions, type UtmKey, type UtmRow } from '@/tools/dev/utm.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    pages: 'Page addresses, one per line', channels: 'Where you will share them', source: 'Source', medium: 'Medium', add: 'Add a channel', remove: (n: string) => `Remove ${n}`, row: (n: number) => `channel ${n}`,
    campaign: 'Campaign name', id: 'Campaign ID (optional)', term: 'Keyword (optional)', content: 'Which ad or button (optional)', campaignPh: 'e.g. ramadan_sale_2027',
    lower: 'Lower case (recommended: Instagram and instagram count as two sources)', space: 'Spaces become', keep: 'keep spaces',
    links: 'Your links', count: (n: string) => (n === '1' ? '1 link' : `${n} links`), qr: 'QR', qrTitle: 'QR code', png: 'Download PNG', csv: 'Download CSV', copyAll: 'Copy all links', close: 'Close',
    bad: (s: string) => `Not a web address, left out: ${s}`, cut: (n: string) => `Only the first ${n} links are made. Use fewer pages or channels.`, need: 'Add a page address and at least one channel with a source.',
    old: 'A pasted link already has utm tags. They will be replaced.', use: 'Use its tags', noCampaign: 'Add a campaign name, so the visits can be grouped in your reports.', noMedium: 'A channel has no medium. Google Analytics needs it to put visits in the right group.',
    presets: 'Saved settings', presetName: 'Name for these settings', save: 'Save', noPresets: 'Nothing saved yet. Save the channels and campaign here to use them again on this device.', tooLong: 'This link is too long for a QR code.',
    more: (n: string) => `Showing the first 100. The copy and the CSV have all ${n}.`,
  },
  id: {
    pages: 'Alamat halaman, satu per baris', channels: 'Tempat membagikannya', source: 'Source (sumber)', medium: 'Medium', add: 'Tambah kanal', remove: (n: string) => `Hapus ${n}`, row: (n: number) => `kanal ${n}`,
    campaign: 'Nama kampanye', id: 'ID kampanye (opsional)', term: 'Kata kunci (opsional)', content: 'Iklan atau tombol yang mana (opsional)', campaignPh: 'mis. promo_ramadan_2027',
    lower: 'Huruf kecil (disarankan: Instagram dan instagram dihitung dua sumber)', space: 'Spasi menjadi', keep: 'tetap spasi',
    links: 'Link Anda', count: (n: string) => `${n} link`, qr: 'QR', qrTitle: 'Kode QR', png: 'Unduh PNG', csv: 'Unduh CSV', copyAll: 'Salin semua link', close: 'Tutup',
    bad: (s: string) => `Bukan alamat web, dilewati: ${s}`, cut: (n: string) => `Hanya ${n} link pertama yang dibuat. Kurangi halaman atau kanalnya.`, need: 'Tambahkan alamat halaman dan minimal satu kanal yang punya source.',
    old: 'Link yang ditempel sudah punya tag utm. Tag itu akan diganti.', use: 'Pakai tag-nya', noCampaign: 'Tambahkan nama kampanye agar kunjungannya bisa dikelompokkan di laporan.', noMedium: 'Ada kanal tanpa medium. Google Analytics membutuhkannya untuk mengelompokkan kunjungan dengan benar.',
    presets: 'Pengaturan tersimpan', presetName: 'Nama pengaturan ini', save: 'Simpan', noPresets: 'Belum ada yang disimpan. Simpan kanal dan kampanye di sini agar bisa dipakai lagi di perangkat ini.', tooLong: 'Link ini terlalu panjang untuk kode QR.',
    more: (n: string) => `Menampilkan 100 pertama. Salinan dan CSV berisi semua ${n} link.`,
  },
};

type Tags = Record<Exclude<UtmKey, 'source' | 'medium'>, string>;
interface Setup { channels: Channel[]; tags: Tags; options: TidyOptions }
interface Preset extends Setup { name: string }

const START: Setup = { channels: [{ source: 'instagram', medium: 'social' }], tags: { campaign: '', id: '', term: '', content: '' }, options: { lower: true, space: '_' } };
const isPresets = (v: unknown): v is Preset[] => Array.isArray(v) && v.every(p => p && typeof p.name === 'string' && Array.isArray(p.channels) && p.tags && p.options);

function QrDialog({ link, onClose, t }: { link: string; onClose: () => void; t: (typeof TR)['en'] }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => { QRCode.toDataURL(link, { width: 720, margin: 3, errorCorrectionLevel: 'M' }).then(setSrc, () => setFailed(true)); }, [link]);
  const save = async () => downloadService.download(await (await fetch(src)).blob(), 'utm-qr.png');
  return (
    <Modal onClose={onClose} title={t.qrTitle}>
      <div className="space-y-3 text-center">
        {failed ? <Alert variant="error">{t.tooLong}</Alert> : src && <img src={src} alt={link} data-testid="qr" className="mx-auto w-64 max-w-full border-2 border-border bg-white" />}
        <p className="break-all text-xs">{link}</p>
        {src && <Button onClick={() => void save()}><Download className="h-4 w-4" />{t.png}</Button>}
      </div>
    </Modal>
  );
}

export default function UtmBuilder({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [pages, setPages] = useState('');
  const [{ channels, tags, options }, setSetup] = useState<Setup>(START);
  const [presets, setPresets] = useStored<Preset[]>('gwt:utm-presets', [], isPresets);
  const [name, setName] = useState('');
  const [qr, setQr] = useState<UtmRow | null>(null);

  const { rows, bad, cut } = useMemo(() => buildAll(pages, channels, tags, options), [pages, channels, tags, options]);
  const old = useMemo(() => pages.split('\n').map(readUtm).find(x => Object.keys(x).length), [pages]);
  const nf = (n: number) => n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
  const patch = (p: Partial<Setup>) => setSetup(s => ({ ...s, ...p }));
  const setChannel = (i: number, c: Partial<Channel>) => patch({ channels: channels.map((x, j) => (j === i ? { ...x, ...c } : x)) });
  const addPreset = (c: Channel) => {
    const kept = channels.filter(x => x.source.trim() || x.medium.trim());
    patch({ channels: kept.some(x => x.source === c.source && x.medium === c.medium) ? kept : [...kept, { source: c.source, medium: c.medium }] });
  };
  const useOld = () => {
    if (!old) return;
    patch({ channels: old.source ? [{ source: old.source, medium: old.medium ?? '' }] : channels, tags: { campaign: old.campaign ?? '', id: old.id ?? '', term: old.term ?? '', content: old.content ?? '' } });
  };
  const savePreset = () => { const n = name.trim(); if (!n) return; setPresets(ps => [...ps.filter(p => p.name !== n), { name: n, channels, tags, options }]); setName(''); };

  const field = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm';
  const h2 = 'text-sm font-black uppercase tracking-wide';
  const chip = 'border-2 border-border bg-muted px-2 py-1 text-xs font-bold';

  return (
    <div className="space-y-5">
      <TextArea label={t.pages} aria-label={t.pages} value={pages} onChange={e => setPages(e.target.value)} placeholder="https://example.com/product" className="!min-h-[5rem]" />
      {bad.length > 0 && <Alert variant="error">{t.bad(bad.slice(0, 5).map(b => b.slice(0, 60)).join(', '))}</Alert>}
      {old && <div className="flex flex-wrap items-center gap-2 text-sm font-semibold"><span>{t.old}</span><button type="button" onClick={useOld} className={chip}>{t.use}</button></div>}

      <section className="space-y-2">
        <h2 className={h2}>{t.channels}</h2>
        <div className="flex flex-wrap gap-1">{CHANNELS.map(c => <button key={c.name} type="button" onClick={() => addPreset(c)} className={chip}>+ {c.name}</button>)}</div>
        <div data-testid="channels" className="space-y-2">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem] gap-2 text-sm font-semibold"><span>{t.source}</span><span>{t.medium}</span><span /></div>
          {channels.map((c, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem] gap-2">
              <input aria-label={`${t.source} ${i + 1}`} value={c.source} onChange={e => setChannel(i, { source: e.target.value })} className={field} />
              <input aria-label={`${t.medium} ${i + 1}`} value={c.medium} onChange={e => setChannel(i, { medium: e.target.value })} className={field} />
              <button type="button" aria-label={t.remove(c.source || t.row(i + 1))} onClick={() => patch({ channels: channels.filter((_, j) => j !== i) })} className="flex items-center justify-center text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <Button variant="secondary" onClick={() => patch({ channels: [...channels, { source: '', medium: '' }] })}><Plus className="h-4 w-4" />{t.add}</Button>
      </section>

      <section className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {UTM_KEYS.filter((k): k is keyof Tags => k !== 'source' && k !== 'medium').map(k => (
          <label key={k} className="space-y-1"><span className="block font-semibold">{t[k]}</span>
            <input value={tags[k]} onChange={e => patch({ tags: { ...tags, [k]: e.target.value } })} placeholder={k === 'campaign' ? t.campaignPh : ''} className={field} />
          </label>
        ))}
      </section>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <label className="flex items-start gap-2"><input type="checkbox" checked={options.lower} onChange={e => patch({ options: { ...options, lower: e.target.checked } })} className="mt-0.5 h-4 w-4 shrink-0 accent-accent" />{t.lower}</label>
        <label className="flex items-center gap-2">{t.space}
          <select value={options.space} onChange={e => patch({ options: { ...options, space: e.target.value as TidyOptions['space'] } })} className="border-2 border-border bg-background px-2 py-1"><option value="_">_</option><option value="-">-</option><option value=" ">{t.keep}</option></select>
        </label>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className={h2}>{t.links}</h2>{rows.length > 0 && <span data-testid="count" className="text-sm text-muted-foreground">{t.count(nf(rows.length))}</span>}</div>
        {!rows.length ? <p className="text-sm font-semibold">{t.need}</p> : (
          <>
            {!tags.campaign.trim() && <p className="text-sm font-semibold">{t.noCampaign}</p>}
            {channels.some(c => c.source.trim() && !c.medium.trim()) && <p className="text-sm font-semibold">{t.noMedium}</p>}
            {cut && <Alert variant="error">{t.cut(nf(MAX_ROWS))}</Alert>}
            <ul data-testid="links" className="space-y-2">
              {rows.slice(0, 100).map((r, i) => (
                <li key={i} className="space-y-2 border-2 border-border bg-muted p-3">
                  <p className="text-xs font-bold text-muted-foreground">{r.source}{r.medium && ` / ${r.medium}`}</p>
                  <p data-testid="link" className="break-all font-mono text-sm">{r.link}</p>
                  <div className="flex flex-wrap gap-2"><CopyButton value={r.link} /><Button variant="secondary" onClick={() => setQr(r)}><QrCode className="h-4 w-4" />{t.qr}</Button></div>
                </li>
              ))}
            </ul>
            {rows.length > 100 && <p className="text-sm text-muted-foreground">{t.more(nf(rows.length))}</p>}
            {rows.length > 1 && (
              <div className="flex flex-wrap gap-2">
                <CopyButton value={rows.map(r => r.link).join('\n')} label={t.copyAll} />
                <Button variant="secondary" onClick={() => void downloadService.download(new Blob(['\uFEFF', toCsv(rows)], { type: 'text/csv;charset=utf-8' }), 'utm-links.csv')}><Download className="h-4 w-4" />{t.csv}</Button>
              </div>
            )}
          </>
        )}
      </section>

      <section className="space-y-2 border-2 border-border p-4">
        <h2 className={h2}>{t.presets}</h2>
        {!presets.length && <p className="text-sm text-muted-foreground">{t.noPresets}</p>}
        <ul data-testid="presets" className="flex flex-wrap gap-2">
          {presets.map(p => (
            <li key={p.name} className="flex max-w-full items-stretch border-2 border-border bg-muted text-sm font-bold">
              <button type="button" onClick={() => setSetup({ channels: p.channels, tags: p.tags, options: p.options })} className="min-w-0 break-words px-3 py-1.5 text-left">{p.name}</button>
              <button type="button" aria-label={t.remove(p.name)} onClick={() => setPresets(ps => ps.filter(x => x.name !== p.name))} className="border-l-2 border-border px-2"><X className="h-3 w-3" /></button>
            </li>
          ))}
        </ul>
        <div className="flex max-w-md gap-2"><input aria-label={t.presetName} placeholder={t.presetName} value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') savePreset(); }} className={field} /><Button variant="secondary" onClick={savePreset} disabled={!name.trim()}><Save className="h-4 w-4" />{t.save}</Button></div>
      </section>

      {qr && <QrDialog link={qr.link} onClose={() => setQr(null)} t={t} />}
    </div>
  );
}
