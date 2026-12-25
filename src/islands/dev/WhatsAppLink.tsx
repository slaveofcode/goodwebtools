import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Download, ExternalLink } from 'lucide-react';
import QRCode from 'qrcode';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { downloadService } from '@/services/download';
import { COUNTRIES, normalizePhone, waButtonHtml, waLink, type PhoneError } from '@/tools/dev/walink.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    intro: 'Make a click-to-chat WhatsApp link for your number, with an optional ready-typed message. Share the link, print the QR code or paste the button on your website. Runs in your browser.',
    country: 'Country code', phone: 'WhatsApp number', phoneHint: 'Type it any way: 0812-3456-7890, +62 812 3456 7890 or 62812…',
    message: 'Pre-filled message (optional)', messagePh: 'Hello, I would like to ask about…',
    link: 'Your WhatsApp link', copyLink: 'Copy link', open: 'Open in WhatsApp', number: 'Number used',
    qr: 'QR code', downloadQr: 'Download QR (PNG)', button: 'Button for your website', buttonLabel: 'Button text',
    buttonDefault: 'Chat on WhatsApp', copyHtml: 'Copy HTML', preview: 'Preview',
    notMobile: 'This looks like a landline, not a mobile number. It works only if that number has WhatsApp (for example WhatsApp Business).',
    errors: {
      empty: 'Type a phone number first.',
      letters: 'A phone number can only have digits (and +, spaces or dashes).',
      tooShort: 'This number is too short. Check that no digits are missing.',
      tooLong: 'This number is too long. A phone number has at most 15 digits including the country code.',
    } as Record<PhoneError, string>,
    privacy: 'Nothing is sent anywhere: the link and QR code are made on your device.',
  },
  id: {
    intro: 'Buat link chat WhatsApp untuk nomor Anda, lengkap dengan pesan yang sudah terisi. Bagikan linknya, cetak kode QR-nya, atau pasang tombolnya di situs Anda. Berjalan di browser Anda.',
    country: 'Kode negara', phone: 'Nomor WhatsApp', phoneHint: 'Ketik bebas: 0812-3456-7890, +62 812 3456 7890, atau 62812…',
    message: 'Pesan otomatis (opsional)', messagePh: 'Halo, saya mau tanya tentang…',
    link: 'Link WhatsApp Anda', copyLink: 'Salin link', open: 'Buka di WhatsApp', number: 'Nomor yang dipakai',
    qr: 'Kode QR', downloadQr: 'Unduh QR (PNG)', button: 'Tombol untuk situs Anda', buttonLabel: 'Teks tombol',
    buttonDefault: 'Chat via WhatsApp', copyHtml: 'Salin HTML', preview: 'Pratinjau',
    notMobile: 'Nomor ini tampaknya nomor telepon rumah/kantor, bukan HP. Link hanya berfungsi bila nomor itu memakai WhatsApp (misalnya WhatsApp Business).',
    errors: {
      empty: 'Ketik nomor telepon dulu.',
      letters: 'Nomor telepon hanya boleh berisi angka (dan +, spasi, atau tanda hubung).',
      tooShort: 'Nomor ini terlalu pendek. Periksa apakah ada angka yang terlewat.',
      tooLong: 'Nomor ini terlalu panjang. Nomor telepon paling banyak 15 angka termasuk kode negara.',
    } as Record<PhoneError, string>,
    privacy: 'Tidak ada yang dikirim ke mana pun: link dan kode QR dibuat di perangkat Anda.',
  },
};

export default function WhatsAppLink({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const uid = useId();
  const [country, setCountry] = useState('62');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [label, setLabel] = useState(t.buttonDefault);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const res = useMemo(() => normalizePhone(phone, country), [phone, country]);
  const link = res.ok ? waLink(res.number, message) : '';
  const html = link ? waButtonHtml(link, label || t.buttonDefault) : '';

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !link) return;
    QRCode.toCanvas(c, link, { errorCorrectionLevel: 'M', width: 240, margin: 2 }, () => {});
  }, [link]);

  const downloadQr = async () => {
    const c = canvasRef.current;
    if (!c) return;
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png'));
    if (blob && res.ok) await downloadService.download(blob, `whatsapp-${res.number}.png`);
  };

  const input = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm';
  const name = (c: (typeof COUNTRIES)[number]) => (lang === 'id' ? c.id : c.en);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_1fr]">
        <div className="space-y-1 text-sm">
          <label htmlFor={`${uid}-cc`} className="block font-semibold">{t.country}</label>
          <select id={`${uid}-cc`} value={country} onChange={e => setCountry(e.target.value)} className="w-full border-2 border-border bg-background px-2 py-2 text-sm">
            {COUNTRIES.map(c => <option key={c.iso} value={c.code}>{name(c)} (+{c.code})</option>)}
          </select>
        </div>
        <div className="space-y-1 text-sm">
          <label htmlFor={`${uid}-ph`} className="block font-semibold">{t.phone}</label>
          <input id={`${uid}-ph`} data-testid="phone" value={phone} onChange={e => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="0812-3456-7890" className={`${input} tabular-nums`} />
          <span className="block text-xs text-muted-foreground">{t.phoneHint}</span>
        </div>
      </div>

      <div className="space-y-1 text-sm">
        <label htmlFor={`${uid}-msg`} className="block font-semibold">{t.message}</label>
        <textarea id={`${uid}-msg`} value={message} onChange={e => setMessage(e.target.value)} rows={3} placeholder={t.messagePh} className={`${input} resize-y`} />
      </div>

      {phone.trim() && !res.ok && <Alert variant="error">{t.errors[res.error]}</Alert>}
      {res.ok && res.mobile === false && <p data-testid="not-mobile" className="border-2 border-border bg-yellow-100 p-3 text-sm text-black">{t.notMobile}</p>}

      {link && (
        <>
          <div className="space-y-2 border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
            <div className="text-xs font-bold uppercase tracking-wide">{t.link}</div>
            <div data-testid="link" className="break-all font-mono text-sm font-bold">{link}</div>
            <div className="text-xs">{t.number}: <span data-testid="number" className="font-mono">+{res.ok ? res.number : ''}</span></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton value={link} label={t.copyLink} />
            <a href={link} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 border-2 border-border bg-accent px-4 py-2 text-sm font-bold uppercase tracking-wide text-accent-foreground shadow-brutal press-brutal">
              <ExternalLink className="h-4 w-4" />{t.open}
            </a>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-sm font-bold">{t.qr}</h3>
              <div className="inline-block border-2 border-border bg-white p-2"><canvas ref={canvasRef} data-testid="qr" className="block max-w-full" /></div>
              <div><Button variant="secondary" onClick={downloadQr}><Download className="h-4 w-4" />{t.downloadQr}</Button></div>
            </div>
            <div className="min-w-0 space-y-2">
              <h3 className="text-sm font-bold">{t.button}</h3>
              <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.buttonLabel}</span>
                <input value={label} onChange={e => setLabel(e.target.value)} className={input} /></label>
              <pre data-testid="html" className="max-h-40 overflow-auto whitespace-pre-wrap break-all border-2 border-border bg-muted p-2 text-xs">{html}</pre>
              <CopyButton value={html} label={t.copyHtml} />
              <div className="text-xs text-muted-foreground">{t.preview}</div>
              <div dangerouslySetInnerHTML={{ __html: html }} />
            </div>
          </div>
        </>
      )}
      <p className="text-xs text-muted-foreground">{t.privacy}</p>
    </div>
  );
}
