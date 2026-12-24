import { useEffect, useMemo, useRef, useState } from 'react';
import { FileDown, FileText } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { downloadService } from '@/services/download';
import {
  TEMPLATES, getTemplate, defaultValues, layoutSurat, letterToText, suratPdf, suratDocx, type Letter, type Values,
} from '@/tools/documents/surat.lib';
import { drawOpsOnCanvas, canvasMeasure, A4 } from '@/tools/documents/doc-draw.lib';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import { SignatureInput } from './SignatureInput';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, Record<string, string>> = {
  en: {
    intro: 'Pick a letter, fill in the fields and the formal Indonesian text is written for you. Edit the text freely, add a signature, then download it as PDF or Word (DOCX) or copy the text. Your draft is kept in this browser; nothing is uploaded.',
    template: 'Letter', details: 'Details', text: 'Letter text', title: 'Title', body: 'Body',
    edited: 'You edited the text, so changes to the details above no longer update it.', rebuild: 'Write it again from the details',
    meterai: 'Add a meterai 10.000 box', meteraiNote: 'The box only marks the place: a physical meterai or an e-meterai still has to be affixed (and signed over) for the letter to carry stamp duty.',
    asn: 'This is a simple leave request letter, not the official ASN leave form (formulir permintaan dan pemberian cuti). Check which form your office requires.',
    pdf: 'Download PDF', docx: 'Download DOCX', copy: 'Copy text', preview: 'Letter preview', page: 'Page',
    language: 'The letter itself is written in formal Indonesian.',
  },
  id: {
    intro: 'Pilih jenis surat, isi datanya, dan teks surat resmi langsung tersusun. Ubah teksnya sesuka Anda, tambahkan tanda tangan, lalu unduh sebagai PDF atau Word (DOCX) atau salin teksnya. Draf disimpan di browser ini; tidak ada yang diunggah.',
    template: 'Jenis surat', details: 'Data', text: 'Teks surat', title: 'Judul', body: 'Isi surat',
    edited: 'Anda sudah mengubah teksnya, jadi perubahan data di atas tidak lagi memperbarui teks.', rebuild: 'Susun ulang dari data',
    meterai: 'Tambah kotak meterai 10.000', meteraiNote: 'Kotak ini hanya penanda tempat: meterai tempel atau e-meterai tetap harus dibubuhkan (dan ditandatangani) agar surat bermeterai.',
    asn: 'Ini surat permohonan cuti sederhana, bukan formulir resmi cuti ASN (formulir permintaan dan pemberian cuti). Tanyakan formulir yang dipakai di kantor Anda.',
    pdf: 'Unduh PDF', docx: 'Unduh DOCX', copy: 'Salin teks', preview: 'Pratinjau surat', page: 'Halaman',
    language: 'Isi surat ditulis dalam bahasa Indonesia resmi.',
  },
};

const STORE = 'gwt:surat:v1';
interface Override { title?: string; body: string }
interface Draft { template: string; values: Record<string, Values>; overrides: Record<string, Override>; meterai: boolean; signature?: string }

const PX = 3; // preview px per mm (times devicePixelRatio)

export default function SuratGenerator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [d, setD] = useState<Draft>({ template: TEMPLATES[0].id, values: {}, overrides: {}, meterai: true });
  const [loaded, setLoaded] = useState(false);
  const [sigImg, setSigImg] = useState<HTMLImageElement | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const s = loadJson<Draft>(STORE);
    if (s && typeof s.template === 'string') setD({ ...s, values: s.values ?? {}, overrides: s.overrides ?? {} });
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) saveJson(STORE, d); }, [d, loaded]);

  const tpl = getTemplate(d.template);
  const values = useMemo(() => ({ ...defaultValues(tpl.id), ...(d.values[tpl.id] ?? {}) }), [tpl.id, d.values]);
  const generated = useMemo(() => tpl.build(values), [tpl, values]);
  const override = d.overrides[tpl.id];
  const letter: Letter = useMemo(() => (override
    ? { ...generated, title: override.title ?? generated.title, body: override.body }
    : generated), [generated, override]);
  const opts = useMemo(() => ({ meterai: tpl.meterai && d.meterai, signature: d.signature }), [tpl.meterai, d.meterai, d.signature]);

  const setValue = (k: string, v: string) => setD(p => ({ ...p, values: { ...p.values, [tpl.id]: { ...values, [k]: v } } }));
  const setOverride = (o: Partial<Override>) => setD(p => ({
    ...p, overrides: { ...p.overrides, [tpl.id]: { title: letter.title, body: letter.body, ...o } },
  }));
  const rebuild = () => setD(p => { const o = { ...p.overrides }; delete o[tpl.id]; return { ...p, overrides: o }; });

  useEffect(() => {
    if (!d.signature) { setSigImg(null); return; }
    let live = true;
    const i = new Image();
    i.onload = () => { if (live) setSigImg(i); };
    i.src = d.signature;
    return () => { live = false; };
  }, [d.signature]);

  // Draw the preview pages.
  useEffect(() => {
    const host = previewRef.current;
    if (!host) return;
    const probe = document.createElement('canvas').getContext('2d');
    if (!probe) return;
    const pages = layoutSurat(letter, canvasMeasure(probe), opts);
    const images = new Map<string, HTMLImageElement>();
    if (d.signature && sigImg) images.set(d.signature, sigImg);
    const k = PX * Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    while (host.children.length > pages.length) host.lastChild?.remove();
    pages.forEach((ops, i) => {
      let c = host.children[i] as HTMLCanvasElement | undefined;
      if (!c) {
        c = document.createElement('canvas');
        c.className = 'block h-auto w-full border-2 border-border bg-white';
        host.appendChild(c);
      }
      c.setAttribute('aria-label', `${t.preview} – ${t.page} ${i + 1}`);
      c.setAttribute('role', 'img');
      c.width = Math.round(A4.w * k);
      c.height = Math.round(A4.h * k);
      const ctx = c.getContext('2d');
      if (ctx) drawOpsOnCanvas(ctx, ops, k, images, A4.w, A4.h);
    });
  }, [letter, opts, d.signature, sigImg, t]);

  const fileBase = `surat-${tpl.id}`;
  const downloadPdf = async () => {
    const bytes = await suratPdf(letter, opts);
    await downloadService.download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${fileBase}.pdf`);
  };
  const downloadDocx = async () => {
    await downloadService.download(await suratDocx(letter, opts), `${fileBase}.docx`);
  };

  const input = 'w-full border-2 border-border bg-muted p-2 text-sm';
  const visible = tpl.fields.filter(f => !f.when || f.when(values));

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <label className="block space-y-1 text-xs"><span className="font-semibold">{t.template}</span>
            <select value={tpl.id} onChange={e => setD(p => ({ ...p, template: e.target.value }))} className={input}>
              {TEMPLATES.map(x => <option key={x.id} value={x.id}>{x.name[lang] ?? x.name.en}</option>)}
            </select>
          </label>
          <p className="text-xs text-muted-foreground">{t.language}</p>

          <fieldset className="space-y-2 border-2 border-border p-3">
            <legend className="px-1 text-xs font-bold uppercase tracking-wide">{t.details}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {visible.map(f => {
                const label = f.label[lang] ?? f.label.en;
                const ph = f.placeholder ? (f.placeholder[lang] ?? f.placeholder.en) : undefined;
                const wide = f.type === 'textarea' ? 'sm:col-span-2' : '';
                return (
                  <label key={f.key} className={`block space-y-1 text-xs ${wide}`}><span className="font-semibold">{label}</span>
                    {f.type === 'textarea' ? (
                      <textarea value={values[f.key] ?? ''} rows={2} placeholder={ph} onChange={e => setValue(f.key, e.target.value)} className={input} />
                    ) : f.type === 'select' ? (
                      <select value={values[f.key] ?? ''} onChange={e => setValue(f.key, e.target.value)} className={input}>
                        {f.options!.map(o => <option key={o.value} value={o.value}>{o.label[lang] ?? o.label.en}</option>)}
                      </select>
                    ) : (
                      <input type={f.type === 'number' ? 'number' : f.type} min={f.type === 'number' ? 1 : undefined} value={values[f.key] ?? ''} placeholder={ph}
                        onChange={e => setValue(f.key, e.target.value)} className={input} />
                    )}
                  </label>
                );
              })}
            </div>
          </fieldset>
          {tpl.id === 'cuti' && values.gaya === 'asn' && <p className="border-l-4 border-amber-500 pl-2 text-xs text-muted-foreground" data-testid="asn-note">{t.asn}</p>}

          <fieldset className="space-y-2 border-2 border-border p-3">
            <legend className="px-1 text-xs font-bold uppercase tracking-wide">{t.text}</legend>
            {letter.title !== undefined && (
              <label className="block space-y-1 text-xs"><span className="font-semibold">{t.title}</span>
                <input value={letter.title} onChange={e => setOverride({ title: e.target.value })} className={input} /></label>
            )}
            <label className="block space-y-1 text-xs"><span className="font-semibold">{t.body}</span>
              <textarea value={letter.body} rows={16} onChange={e => setOverride({ body: e.target.value })} className={`${input} font-mono text-xs`} /></label>
            {override && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{t.edited}</span>
                <button type="button" className="underline" onClick={rebuild}>{t.rebuild}</button>
              </div>
            )}
          </fieldset>

          <SignatureInput lang={lang} value={d.signature} onChange={v => setD(p => ({ ...p, signature: v }))} />
          {tpl.meterai && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={d.meterai} onChange={e => setD(p => ({ ...p, meterai: e.target.checked }))} className="accent-accent" />
                {t.meterai}
              </label>
              {d.meterai && <p className="border-l-4 border-amber-500 pl-2 text-xs text-muted-foreground">{t.meteraiNote}</p>}
            </>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={downloadPdf}><FileDown className="h-4 w-4" />{t.pdf}</Button>
            <Button variant="secondary" onClick={downloadDocx}><FileText className="h-4 w-4" />{t.docx}</Button>
            <CopyButton value={letterToText(letter)} label={t.copy} />
          </div>
          <div ref={previewRef} className="space-y-3" data-testid="surat-preview" />
        </div>
      </div>
    </div>
  );
}
