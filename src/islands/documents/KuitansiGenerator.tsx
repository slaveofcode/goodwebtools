import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Printer, FileDown } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { downloadService } from '@/services/download';
import {
  parseRupiah, formatThousands, amountWords, needsMeterai, nextReceiptNumber, kuitansiPdf,
  drawKuitansi, slotOrigins, KUITANSI_W, KUITANSI_H, A4, type KuitansiData, type PerPage,
} from '@/tools/documents/kuitansi.lib';
import { todayIso, loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import { SignatureInput } from './SignatureInput';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, Record<string, string>> = {
  en: {
    intro: 'Make a classic Indonesian receipt (kuitansi): fill in who paid, how much and for what — the amount in words (terbilang) is written for you. Print 1, 2 or 3 per A4 page, or save as PDF or PNG. Everything stays in your browser.',
    number: 'Receipt no.', next: 'Use next number', date: 'Date', city: 'City', from: 'Received from', amount: 'Amount (Rp)',
    words: 'Amount in words', wordsAuto: 'Written automatically from the amount; you can edit it.', wordsReset: 'Write it again from the amount',
    purpose: 'For payment of', receiver: 'Receiver’s name', meterai: 'Add a stamp-duty (meterai 10.000) box',
    meteraiNote: 'This box is only a placeholder: a physical meterai or an e-meterai must still be affixed. Under UU 10/2020 stamp duty is required on receipts for amounts above Rp5.000.000.',
    meteraiSuggest: 'This amount is above Rp5.000.000, so the receipt needs a Rp10.000 meterai (UU 10/2020).',
    perPage: 'Copies per A4 page', pdf: 'Download PDF', png: 'Download PNG', print: 'Print', preview: 'Receipt preview',
    noAmount: 'Enter the amount first.', popup: 'Allow pop-ups for this site to print.',
    fromPh: 'Name of the payer', purposePh: 'e.g. House rent for January 2027', receiverPh: 'Your name', cityPh: 'e.g. Jakarta',
  },
  id: {
    intro: 'Buat kuitansi klasik: isi siapa yang membayar, berapa, dan untuk apa — terbilang ditulis otomatis. Cetak 1, 2, atau 3 per halaman A4, atau simpan sebagai PDF atau PNG. Semuanya tetap di browser Anda.',
    number: 'No. kuitansi', next: 'Pakai nomor berikutnya', date: 'Tanggal', city: 'Kota', from: 'Sudah terima dari', amount: 'Jumlah (Rp)',
    words: 'Terbilang', wordsAuto: 'Ditulis otomatis dari jumlah; bisa Anda ubah.', wordsReset: 'Tulis ulang dari jumlah',
    purpose: 'Untuk pembayaran', receiver: 'Nama penerima', meterai: 'Tambah kotak meterai 10.000',
    meteraiNote: 'Kotak ini hanya penanda tempat: meterai tempel atau e-meterai tetap harus dibubuhkan. Menurut UU 10/2020, bea meterai wajib untuk kuitansi bernilai di atas Rp5.000.000.',
    meteraiSuggest: 'Jumlah ini di atas Rp5.000.000, jadi kuitansi perlu meterai Rp10.000 (UU 10/2020).',
    perPage: 'Jumlah per halaman A4', pdf: 'Unduh PDF', png: 'Unduh PNG', print: 'Cetak', preview: 'Pratinjau kuitansi',
    noAmount: 'Isi jumlah uangnya dulu.', popup: 'Izinkan pop-up untuk situs ini agar bisa mencetak.',
    fromPh: 'Nama pembayar', purposePh: 'mis. Sewa rumah bulan Januari 2027', receiverPh: 'Nama Anda', cityPh: 'mis. Jakarta',
  },
};

const STORE = 'gwt:kuitansi:v1';
interface Saved { draft?: Partial<Form>; lastNumber?: string }
interface Form {
  number: string; date: string; city: string; from: string; amountText: string; words: string; wordsEdited: boolean;
  purpose: string; receiver: string; meterai: boolean; signature?: string; perPage: PerPage;
}

const PREVIEW_PX = 6; // px per mm
const EXPORT_PX = 12; // ≈ 300 dpi

function loadImg(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

export default function KuitansiGenerator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [f, setF] = useState<Form>({
    number: '001', date: '', city: '', from: '', amountText: '', words: '', wordsEdited: false,
    purpose: '', receiver: '', meterai: false, perPage: 2,
  });
  const [lastNumber, setLastNumber] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [sigImg, setSigImg] = useState<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Restore the draft (and the last receipt number) after mount.
  useEffect(() => {
    const s = loadJson<Saved>(STORE);
    setF(prev => {
      const next = { ...prev, ...(s?.draft ?? {}) };
      if (!s?.draft && s?.lastNumber) next.number = nextReceiptNumber(s.lastNumber);
      if (!next.date) next.date = todayIso();
      return next;
    });
    if (s?.lastNumber) setLastNumber(s.lastNumber);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) saveJson(STORE, { draft: f, lastNumber } satisfies Saved);
  }, [f, lastNumber, loaded]);

  useEffect(() => {
    if (!f.signature) { setSigImg(null); return; }
    let live = true;
    loadImg(f.signature).then(i => { if (live) setSigImg(i); }, () => {});
    return () => { live = false; };
  }, [f.signature]);

  const amount = parseRupiah(f.amountText);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF(p => ({ ...p, [k]: v }));

  const data: KuitansiData = useMemo(() => ({
    number: f.number, date: f.date, city: f.city, from: f.from, amount,
    words: f.wordsEdited ? f.words : amountWords(amount), purpose: f.purpose, receiver: f.receiver,
    meterai: f.meterai, signature: f.signature,
  }), [f, amount]);

  const images = useMemo(() => {
    const m = new Map<string, HTMLImageElement>();
    if (f.signature && sigImg) m.set(f.signature, sigImg);
    return m;
  }, [f.signature, sigImg]);

  const render = (canvas: HTMLCanvasElement, px: number) => {
    canvas.width = Math.round(KUITANSI_W * px);
    canvas.height = Math.round(KUITANSI_H * px);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawKuitansi(ctx, data, px, images);
  };

  useEffect(() => {
    if (canvasRef.current) render(canvasRef.current, PREVIEW_PX);
  });

  const onAmount = (v: string) => {
    const n = parseRupiah(v);
    setF(p => ({ ...p, amountText: formatThousands(n), meterai: p.meterai || (needsMeterai(n) && !needsMeterai(parseRupiah(p.amountText))) }));
  };

  const recordNumber = () => setLastNumber(f.number);
  const ready = () => { if (!amount) { setError(t.noAmount); return false; } setError(''); return true; };
  const fileBase = `kuitansi-${(f.number || 'baru').replace(/[^\w-]+/g, '-')}`;

  const downloadPdf = async () => {
    if (!ready()) return;
    const bytes = await kuitansiPdf(data, f.perPage);
    await downloadService.download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${fileBase}.pdf`);
    recordNumber();
  };

  const downloadPng = async () => {
    if (!ready()) return;
    const c = document.createElement('canvas');
    render(c, EXPORT_PX);
    const blob = await new Promise<Blob | null>(res => c.toBlob(res, 'image/png'));
    if (blob) await downloadService.download(blob, `${fileBase}.png`);
    recordNumber();
  };

  const print = () => {
    if (!ready()) return;
    const c = document.createElement('canvas');
    render(c, 10);
    const src = c.toDataURL('image/png');
    const w = window.open('', '_blank');
    if (!w) { setError(t.popup); return; }
    const imgs = slotOrigins(f.perPage).map(s =>
      `<img src="${src}" style="position:absolute;left:${s.x}mm;top:${s.y}mm;width:${KUITANSI_W}mm;height:${KUITANSI_H}mm">`).join('');
    const cuts = Array.from({ length: f.perPage - 1 }, (_, i) =>
      `<div style="position:absolute;left:5mm;right:5mm;top:${(A4.h / f.perPage) * (i + 1)}mm;border-top:1px dashed #999"></div>`).join('');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Kuitansi ${f.number}</title><style>@page{size:A4;margin:0}html,body{margin:0}.page{position:relative;width:${A4.w}mm;height:${A4.h}mm}</style></head><body><div class="page">${imgs}${cuts}</div></body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
    recordNumber();
  };

  const input = 'w-full border-2 border-border bg-muted p-2 text-sm';
  const suggested = lastNumber ? nextReceiptNumber(lastNumber) : '';

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs"><span className="font-semibold">{t.number}</span>
              <input value={f.number} onChange={e => set('number', e.target.value)} className={input} /></label>
            <label className="space-y-1 text-xs"><span className="font-semibold">{t.date}</span>
              <input type="date" value={f.date} onChange={e => set('date', e.target.value)} className={input} /></label>
          </div>
          {suggested && suggested !== f.number && (
            <button type="button" className="text-xs underline" onClick={() => set('number', suggested)}>{t.next}: {suggested}</button>
          )}
          <label className="block space-y-1 text-xs"><span className="font-semibold">{t.from}</span>
            <input value={f.from} onChange={e => set('from', e.target.value)} placeholder={t.fromPh} className={input} /></label>
          <label className="block space-y-1 text-xs"><span className="font-semibold">{t.amount}</span>
            <input value={f.amountText} onChange={e => onAmount(e.target.value)} inputMode="numeric" placeholder="1.500.000" className={`${input} font-bold`} /></label>
          <label className="block space-y-1 text-xs"><span className="font-semibold">{t.words}</span>
            <textarea value={data.words} rows={2} className={input}
              onChange={e => setF(p => ({ ...p, words: e.target.value, wordsEdited: true }))} /></label>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>{t.wordsAuto}</span>
            {f.wordsEdited && <button type="button" className="underline" onClick={() => setF(p => ({ ...p, wordsEdited: false }))}>{t.wordsReset}</button>}
          </div>
          <label className="block space-y-1 text-xs"><span className="font-semibold">{t.purpose}</span>
            <textarea value={f.purpose} onChange={e => set('purpose', e.target.value)} rows={2} placeholder={t.purposePh} className={input} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs"><span className="font-semibold">{t.city}</span>
              <input value={f.city} onChange={e => set('city', e.target.value)} placeholder={t.cityPh} className={input} /></label>
            <label className="space-y-1 text-xs"><span className="font-semibold">{t.receiver}</span>
              <input value={f.receiver} onChange={e => set('receiver', e.target.value)} placeholder={t.receiverPh} className={input} /></label>
          </div>
          <SignatureInput lang={lang} value={f.signature} onChange={v => set('signature', v)} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.meterai} onChange={e => set('meterai', e.target.checked)} className="accent-accent" />
            {t.meterai}
          </label>
          {needsMeterai(amount) && !f.meterai && <p className="text-xs font-semibold text-amber-700 dark:text-amber-400" data-testid="meterai-suggest">{t.meteraiSuggest}</p>}
          {f.meterai && <p className="border-l-4 border-amber-500 pl-2 text-xs text-muted-foreground" data-testid="meterai-note">{t.meteraiNote}</p>}
        </div>

        <div className="min-w-0 space-y-3">
          <canvas ref={canvasRef} role="img" aria-label={t.preview} data-testid="kuitansi-preview"
            className="block h-auto w-full border-2 border-border bg-white" />
          <label className="flex items-center gap-2 text-sm"><span className="font-semibold">{t.perPage}</span>
            <select value={f.perPage} onChange={e => set('perPage', Number(e.target.value) as PerPage)} className="border-2 border-border bg-muted p-1.5 text-sm">
              <option value={1}>1</option><option value={2}>2</option><option value={3}>3</option>
            </select>
          </label>
          {error && <Alert variant="error">{error}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={downloadPdf}><FileDown className="h-4 w-4" />{t.pdf}</Button>
            <Button variant="secondary" onClick={downloadPng}><Download className="h-4 w-4" />{t.png}</Button>
            <Button variant="secondary" onClick={print}><Printer className="h-4 w-4" />{t.print}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
