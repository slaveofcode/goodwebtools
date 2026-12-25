import { useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { TextArea } from '@/components/ui/TextArea';
import {
  certWarnings, currentCert, daysLeft, issuerLabel, normalizeHost, parseSslAnswer,
  type CertWarning, type LiveResult, type SslAnswer,
} from '@/tools/network/ssl.lib';
import { decodeCertificate, fingerprintSha256, pemToDer, type CertInfo } from '@/tools/network/x509.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    intro: 'Check a website’s SSL/TLS certificate: when it expires, who issued it, which names it covers and the certificates issued before it. Or paste a PEM certificate to read it.',
    modeSite: 'Check a website', modePem: 'Decode a certificate (PEM)',
    host: 'Website (domain name)', check: 'Check', checking: 'Checking…',
    empty: 'Type a domain name such as example.com.', invalid: 'That doesn’t look like a public domain name.',
    ip: 'Type the domain name, not an IP address: certificates are issued for names.',
    rate: 'Too many checks in a short time. Wait a minute and try again.',
    failed: 'The check could not be done right now. Try again in a moment.',
    live: 'Live HTTPS check',
    liveOk: (s: number) => `The site answers over HTTPS (status ${s}).`, redirects: (l: string) => `It redirects to ${l}`,
    liveErr: { timeout: 'The site did not answer over HTTPS in time.', tls: 'The HTTPS connection failed: the certificate or TLS setup is not accepted.', dns: 'The domain name could not be resolved.', network: 'The site could not be reached over HTTPS.' },
    ctDown: 'Certificate Transparency logs temporarily unavailable (Cert Spotter and crt.sh are busy or down). The live check above still worked; try again in a minute for the certificate details.',
    source: (s: string): string => s === 'certspotter' ? 'From Cert Spotter (certificates that have not expired yet).' : 'From crt.sh (full history).',
    retry: 'Try again',
    ctNone: 'No certificates for this exact name were found in the Certificate Transparency logs.',
    current: 'Certificate in use (newest valid)', noValid: 'None of the logged certificates for this name is valid right now. The log search can lag a few days behind brand-new certificates, so check the live result above too.',
    days: (n: number) => n < 0 ? `Expired ${-n} day${n === -1 ? '' : 's'} ago` : `${n} day${n === 1 ? '' : 's'} left`,
    issuer: 'Issuer', validFrom: 'Valid from', validTo: 'Expires', names: 'Names (SANs)', serial: 'Serial',
    subject: 'Subject', key: 'Public key', sig: 'Signature', fp: 'SHA-256 fingerprint', selfSigned: 'Self-signed', ca: 'CA certificate',
    warn: {
      expired: 'This certificate has expired. Browsers show a security warning.',
      'expires-soon': 'Expires in less than 30 days. Make sure it renews automatically.',
      'not-yet-valid': 'This certificate is not valid yet.',
      'host-mismatch': 'The domain you checked is not one of the names on this certificate.',
    } as Record<CertWarning, string>,
    history: (n: number, total: number) => total > n ? `Certificate history (newest ${n} of ${total})` : `Certificate history (${total})`,
    status: 'Status', period: 'Valid', valid: 'Valid', expired: 'Expired', future: 'Not yet valid', view: 'View on crt.sh',
    checkedAt: (d: string) => `Checked ${d}. Results are kept for up to an hour.`,
    wildcard: 'Only certificates logged for this exact name are listed. A wildcard certificate (*.example.com) is listed under its parent name: check that name too.',
    pem: 'PEM certificate', pemPh: '-----BEGIN CERTIFICATE-----\n…\n-----END CERTIFICATE-----',
    pemErr: 'No certificate found. Paste the text between and including the BEGIN CERTIFICATE and END CERTIFICATE lines.',
    pemBad: 'This certificate could not be read.', certN: (i: number) => `Certificate ${i}`,
    privacy: 'Website check: the domain name you type is sent to this site’s server (goodwebtools.com, on Cloudflare), which opens https://<domain>/ once and asks Cert Spotter or crt.sh (public Certificate Transparency log searches) for its certificates. The answer is cached for an hour per domain, without your IP. Pasted PEM certificates are read in your browser and never sent anywhere.',
  },
  id: {
    intro: 'Cek sertifikat SSL/TLS sebuah situs: kapan kedaluwarsa, siapa penerbitnya, nama apa saja yang dicakup, dan sertifikat yang terbit sebelumnya. Atau tempel sertifikat PEM untuk membacanya.',
    modeSite: 'Cek situs web', modePem: 'Baca sertifikat (PEM)',
    host: 'Situs web (nama domain)', check: 'Cek', checking: 'Mengecek…',
    empty: 'Ketik nama domain seperti contoh.co.id.', invalid: 'Itu sepertinya bukan nama domain publik.',
    ip: 'Ketik nama domain, bukan alamat IP: sertifikat diterbitkan untuk nama.',
    rate: 'Terlalu banyak pengecekan dalam waktu singkat. Tunggu sebentar lalu coba lagi.',
    failed: 'Pengecekan tidak bisa dilakukan sekarang. Coba lagi sebentar lagi.',
    live: 'Cek HTTPS langsung',
    liveOk: (s: number) => `Situs menjawab lewat HTTPS (status ${s}).`, redirects: (l: string) => `Dialihkan ke ${l}`,
    liveErr: { timeout: 'Situs tidak menjawab lewat HTTPS tepat waktu.', tls: 'Koneksi HTTPS gagal: sertifikat atau pengaturan TLS-nya tidak diterima.', dns: 'Nama domain tidak bisa di-resolve.', network: 'Situs tidak bisa dihubungi lewat HTTPS.' },
    ctDown: 'Log Certificate Transparency sementara tidak tersedia (Cert Spotter dan crt.sh sedang sibuk atau gangguan). Cek HTTPS di atas tetap berhasil; coba lagi sebentar lagi untuk detail sertifikat.',
    source: (s: string): string => s === 'certspotter' ? 'Dari Cert Spotter (sertifikat yang belum kedaluwarsa).' : 'Dari crt.sh (riwayat lengkap).',
    retry: 'Coba lagi',
    ctNone: 'Tidak ada sertifikat untuk nama persis ini di log Certificate Transparency.',
    current: 'Sertifikat yang dipakai (terbaru yang berlaku)', noValid: 'Tidak ada sertifikat tercatat untuk nama ini yang berlaku saat ini. Pencarian log bisa tertinggal beberapa hari dari sertifikat yang baru terbit, jadi lihat juga hasil cek langsung di atas.',
    days: (n: number) => n < 0 ? `Kedaluwarsa ${-n} hari lalu` : `Sisa ${n} hari`,
    issuer: 'Penerbit', validFrom: 'Berlaku sejak', validTo: 'Kedaluwarsa', names: 'Nama (SAN)', serial: 'Nomor seri',
    subject: 'Subjek', key: 'Kunci publik', sig: 'Tanda tangan', fp: 'Sidik jari SHA-256', selfSigned: 'Ditandatangani sendiri', ca: 'Sertifikat CA',
    warn: {
      expired: 'Sertifikat ini sudah kedaluwarsa. Browser akan menampilkan peringatan keamanan.',
      'expires-soon': 'Kedaluwarsa kurang dari 30 hari lagi. Pastikan diperpanjang otomatis.',
      'not-yet-valid': 'Sertifikat ini belum berlaku.',
      'host-mismatch': 'Domain yang Anda cek tidak termasuk nama di sertifikat ini.',
    } as Record<CertWarning, string>,
    history: (n: number, total: number) => total > n ? `Riwayat sertifikat (${n} terbaru dari ${total})` : `Riwayat sertifikat (${total})`,
    status: 'Status', period: 'Masa berlaku', valid: 'Berlaku', expired: 'Kedaluwarsa', future: 'Belum berlaku', view: 'Lihat di crt.sh',
    checkedAt: (d: string) => `Dicek ${d}. Hasil disimpan paling lama satu jam.`,
    wildcard: 'Hanya sertifikat yang tercatat untuk nama persis ini yang ditampilkan. Sertifikat wildcard (*.contoh.co.id) tercatat di nama induknya: cek juga nama itu.',
    pem: 'Sertifikat PEM', pemPh: '-----BEGIN CERTIFICATE-----\n…\n-----END CERTIFICATE-----',
    pemErr: 'Sertifikat tidak ditemukan. Tempel teksnya mulai dari baris BEGIN CERTIFICATE sampai END CERTIFICATE.',
    pemBad: 'Sertifikat ini tidak bisa dibaca.', certN: (i: number) => `Sertifikat ${i}`,
    privacy: 'Cek situs: nama domain yang Anda ketik dikirim ke server situs ini (goodwebtools.com, di Cloudflare), yang lalu membuka https://<domain>/ sekali dan menanyakan sertifikatnya ke Cert Spotter atau crt.sh (pencarian log Certificate Transparency publik). Hasilnya disimpan di cache selama satu jam per domain, tanpa IP Anda. Sertifikat PEM yang Anda tempel dibaca di browser Anda saja dan tidak dikirim ke mana pun.',
  },
};
type T = typeof TR.en;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 border-t border-border py-1.5 first:border-t-0 sm:grid-cols-[10rem_1fr] sm:gap-2">
      <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function Countdown({ notAfter, t, testId }: { notAfter: string; t: T; testId: string }) {
  const n = daysLeft(notAfter);
  const tone = n < 0 ? 'bg-red-400' : n < 30 ? 'bg-yellow-300' : 'bg-green-400';
  return <div data-testid={testId} className={`inline-block border-2 border-border px-3 py-1 text-2xl font-black text-black shadow-brutal-sm ${tone}`}>{t.days(n)}</div>;
}

function Warnings({ list, t }: { list: CertWarning[]; t: T }) {
  if (!list.length) return null;
  return <ul className="space-y-1" data-testid="ssl-warnings">{list.map(w => <li key={w} className="border-2 border-border bg-yellow-300 p-2 text-sm font-medium text-black">{t.warn[w]}</li>)}</ul>;
}

function liveText(live: LiveResult, t: T) {
  if (live.ok) return <>{t.liveOk(live.status)}{live.location ? <span className="block break-all text-xs">{t.redirects(live.location)}</span> : null}</>;
  return t.liveErr[live.error] ?? t.liveErr.network;
}

export default function SslChecker({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const locale = lang === 'id' ? 'id-ID' : 'en-GB';
  const fmt = (iso: string) => { try { return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)); } catch { return iso; } };
  const day = (iso: string) => { try { return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso)); } catch { return iso; } };

  const [mode, setMode] = useState<'site' | 'pem'>('site');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState<SslAnswer | null>(null);

  const [pem, setPem] = useState('');
  const [decoded, setDecoded] = useState<({ info: CertInfo; fp: string } | { error: true })[] | null>(null);
  const [pemError, setPemError] = useState('');

  const check = async (e?: FormEvent) => {
    e?.preventDefault();
    const h = normalizeHost(input);
    if (!h.ok) { setError(t[h.error]); setAnswer(null); return; }
    setError(''); setBusy(true);
    try {
      const res = await fetch('/api/ssl?host=' + encodeURIComponent(h.host), { headers: { accept: 'application/json' } });
      if (res.status === 429) { setError(t.rate); setAnswer(null); return; }
      if (res.status === 400) { setError(t.invalid); setAnswer(null); return; }
      const body = parseSslAnswer(res.ok ? await res.json() : null);
      if (!body) throw new Error('bad answer');
      setAnswer(body);
    } catch {
      setError(t.failed); setAnswer(null);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!pem.trim()) { setDecoded(null); setPemError(''); return; }
    const ders = pemToDer(pem);
    if (!ders.length) { setDecoded(null); setPemError(t.pemErr); return; }
    setPemError('');
    let alive = true;
    void Promise.all(ders.map(async der => {
      try { return { info: decodeCertificate(der), fp: await fingerprintSha256(der).catch(() => '') }; } catch { return { error: true as const }; }
    })).then(list => { if (alive) setDecoded(list); });
    return () => { alive = false; };
  }, [pem, t.pemErr]);

  const ct = answer?.ct;
  const certs = ct?.status === 'ok' ? ct.certs : [];
  const cur = answer && ct?.status === 'ok' ? currentCert(certs, answer.host) : null;
  const now = Date.now();
  const chip = (active: boolean) => (active ? 'primary' as const : 'secondary' as const);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant={chip(mode === 'site')} aria-pressed={mode === 'site'} onClick={() => setMode('site')}>{t.modeSite}</Button>
        <Button variant={chip(mode === 'pem')} aria-pressed={mode === 'pem'} onClick={() => setMode('pem')}>{t.modePem}</Button>
      </div>

      {mode === 'site' && (
        <>
          <form onSubmit={check} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-1 text-sm">
              <label htmlFor="ssl-host" className="block font-semibold">{t.host}</label>
              <input id="ssl-host" value={input} onChange={e => setInput(e.target.value)} placeholder="example.com"
                autoCapitalize="none" autoComplete="off" spellCheck={false} inputMode="url" className="w-full border-2 border-border bg-muted p-2 font-mono" />
            </div>
            <Button type="submit" disabled={busy}><ShieldCheck className="h-4 w-4" />{busy ? t.checking : t.check}</Button>
          </form>
          {error && <Alert variant="error">{error}</Alert>}

          {answer && (
            <div className="space-y-5">
              <section className="space-y-1">
                <h3 className="text-sm font-bold">{t.live}</h3>
                <p data-testid="ssl-live" className={`border-2 border-border p-2 text-sm font-medium text-black ${answer.live.ok ? 'bg-green-400' : 'bg-red-400'}`}>{liveText(answer.live, t)}</p>
              </section>

              {ct?.status === 'unavailable' && (
                <div className="space-y-2" data-testid="ssl-ct-down">
                  <p className="border-2 border-border bg-yellow-300 p-2 text-sm font-medium text-black">{t.ctDown}</p>
                  <Button variant="secondary" onClick={() => void check()} disabled={busy}><RefreshCw className="h-4 w-4" />{t.retry}</Button>
                </div>
              )}
              {ct?.status === 'ok' && certs.length === 0 && <p className="text-sm">{t.ctNone}</p>}

              {ct?.status === 'ok' && certs.length > 0 && (
                <section className="space-y-2 border-2 border-border p-3 shadow-brutal-sm" data-testid="ssl-current">
                  <h3 className="text-sm font-bold">{t.current}</h3>
                  {cur ? (
                    <>
                      <Countdown notAfter={cur.notAfter} t={t} testId="ssl-days" />
                      <Warnings list={certWarnings(cur, answer.host)} t={t} />
                      <dl>
                        <Field label={t.issuer}>{issuerLabel(cur.issuer)}</Field>
                        <Field label={t.validFrom}>{fmt(cur.notBefore)}</Field>
                        <Field label={t.validTo}>{fmt(cur.notAfter)}</Field>
                        <Field label={t.names}><span data-testid="ssl-sans" className="font-mono text-xs">{cur.sans.join(', ')}</span></Field>
                        {cur.serial
                          ? <Field label={t.serial}><span className="font-mono text-xs">{cur.serial}</span></Field>
                          : cur.sha256 ? <Field label={t.fp}><span className="break-all font-mono text-xs">{cur.sha256}</span></Field> : null}
                      </dl>
                    </>
                  ) : <p data-testid="ssl-no-valid" className="border-2 border-border bg-red-400 p-2 text-sm font-medium text-black">{t.noValid}</p>}
                </section>
              )}

              {ct?.status === 'ok' && certs.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-sm font-bold">{t.history(certs.length, ct.total)}</h3>
                  <div className="overflow-x-auto border-2 border-border">
                    <table className="w-full text-left text-sm" data-testid="ssl-history">
                      <thead className="bg-muted text-xs"><tr><th className="p-2">{t.issuer}</th><th className="p-2">{t.period}</th><th className="p-2">{t.status}</th></tr></thead>
                      <tbody>
                        {certs.map(c => {
                          const st = new Date(c.notAfter).getTime() <= now ? 'expired' : new Date(c.notBefore).getTime() > now ? 'future' : 'valid';
                          return (
                            <tr key={c.serial || c.sha256} className="border-t border-border align-top">
                              <td className="p-2 text-xs">{issuerLabel(c.issuer)}
                                {(c.id > 0 || c.sha256) && <a className="mt-0.5 flex items-center gap-1 underline" href={c.id > 0 ? `https://crt.sh/?id=${c.id}` : `https://crt.sh/?q=${c.sha256}`} target="_blank" rel="noopener noreferrer">{t.view}<ExternalLink className="h-3 w-3" /></a>}
                              </td>
                              <td className="p-2 text-xs"><span className="whitespace-nowrap">{day(c.notBefore)} –</span> <span className="whitespace-nowrap">{day(c.notAfter)}</span></td>
                              <td className="p-2"><span className={`border-2 border-border px-1.5 text-xs font-bold text-black ${st === 'valid' ? 'bg-green-400' : st === 'expired' ? 'bg-red-400' : 'bg-yellow-300'}`}>{t[st]}</span></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {ct.source && <p data-testid="ssl-source" className="text-xs text-muted-foreground">{t.source(ct.source)}</p>}
                  <p className="text-xs text-muted-foreground">{t.wildcard}</p>
                </section>
              )}
              {answer.checkedAt && <p className="text-xs text-muted-foreground">{t.checkedAt(fmt(answer.checkedAt))}</p>}
            </div>
          )}
        </>
      )}

      {mode === 'pem' && (
        <div className="space-y-3">
          <TextArea label={t.pem} value={pem} onChange={e => setPem(e.target.value)} placeholder={t.pemPh} />
          {pemError && <Alert variant="error">{pemError}</Alert>}
          {decoded?.map((d, i) => (
            <section key={i} className="space-y-2 border-2 border-border p-3 shadow-brutal-sm" data-testid="pem-cert">
              <h3 className="text-sm font-bold">{t.certN(i + 1)}{'info' in d && d.info.subjectCN ? ` · ${d.info.subjectCN}` : ''}</h3>
              {'error' in d ? <Alert variant="error">{t.pemBad}</Alert> : (
                <>
                  <Countdown notAfter={d.info.notAfter} t={t} testId="pem-days" />
                  <Warnings list={certWarnings({ notBefore: d.info.notBefore, notAfter: d.info.notAfter, sans: d.info.dnsNames }, null)} t={t} />
                  <dl>
                    <Field label={t.subject}>{d.info.subject}</Field>
                    <Field label={t.issuer}>{d.info.issuer}{d.info.selfSigned ? ` (${t.selfSigned})` : ''}</Field>
                    <Field label={t.validFrom}>{fmt(d.info.notBefore)}</Field>
                    <Field label={t.validTo}>{fmt(d.info.notAfter)}</Field>
                    {(d.info.dnsNames.length > 0 || d.info.ipAddresses.length > 0) && (
                      <Field label={t.names}><span className="font-mono text-xs">{[...d.info.dnsNames, ...d.info.ipAddresses].join(', ')}</span></Field>
                    )}
                    <Field label={t.key}>{d.info.publicKey}{d.info.isCA ? ` · ${t.ca}` : ''}</Field>
                    <Field label={t.sig}>{d.info.signatureAlgorithm}</Field>
                    <Field label={t.serial}><span className="font-mono text-xs">{d.info.serial}</span></Field>
                    {d.fp && <Field label={t.fp}><span className="font-mono text-xs">{d.fp}</span></Field>}
                  </dl>
                </>
              )}
            </section>
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground">{t.privacy}</p>
    </div>
  );
}
