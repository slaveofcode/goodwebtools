import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { expandIPv6, infoRows, ipv6Prefix64, parseIpInfo, type InfoRow, type IpInfo } from '@/tools/network/myip.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; loading: string; yourIp: string; copy: string; refresh: string; error: string;
  labels: Record<InfoRow['key'], string>; v4: string; v6: string; unknown: string; full: string; prefix: string;
  approx: string; privacy: string;
}> = {
  en: {
    intro: 'Your public IP address is the address websites see when you connect. It comes from your internet provider (or your VPN), not from your device.',
    loading: 'Checking your IP address…', yourIp: 'Your public IP address', copy: 'Copy IP', refresh: 'Check again',
    error: 'Your IP address could not be checked. Check your connection and try again.',
    labels: { country: 'Country', location: 'Approximate location', timezone: 'Time zone', network: 'Network (ASN)', colo: 'Cloudflare data centre', connection: 'Connection' },
    v4: 'You are connected over IPv4.', v6: 'You are connected over IPv6, so your network and browser support IPv6.', unknown: 'The address type is unknown.',
    full: 'Full form', prefix: 'Your /64 network',
    approx: 'The location comes from IP databases and is often the city of your provider’s network hub, not your address.',
    privacy: 'Your browser asks this site’s own server (goodwebtools.com, on Cloudflare) for the IP it sees and what Cloudflare already knows about the connection. No other service is asked, and the IP is not logged or stored.',
  },
  id: {
    intro: 'Alamat IP publik adalah alamat yang dilihat situs web saat Anda terhubung. Alamat ini berasal dari penyedia internet (atau VPN) Anda, bukan dari perangkat Anda.',
    loading: 'Mengecek alamat IP Anda…', yourIp: 'Alamat IP publik Anda', copy: 'Salin IP', refresh: 'Cek lagi',
    error: 'Alamat IP Anda tidak bisa dicek. Periksa koneksi Anda lalu coba lagi.',
    labels: { country: 'Negara', location: 'Perkiraan lokasi', timezone: 'Zona waktu', network: 'Jaringan (ASN)', colo: 'Pusat data Cloudflare', connection: 'Koneksi' },
    v4: 'Anda terhubung lewat IPv4.', v6: 'Anda terhubung lewat IPv6, jadi jaringan dan browser Anda mendukung IPv6.', unknown: 'Jenis alamat tidak diketahui.',
    full: 'Bentuk lengkap', prefix: 'Jaringan /64 Anda',
    approx: 'Lokasi berasal dari database IP dan sering kali menunjuk kota pusat jaringan penyedia internet Anda, bukan alamat Anda.',
    privacy: 'Browser Anda meminta server situs ini sendiri (goodwebtools.com, di Cloudflare) untuk alamat IP yang terlihat dan info koneksi yang sudah diketahui Cloudflare. Tidak ada layanan lain yang ditanya, dan IP Anda tidak dicatat atau disimpan.',
  },
};

export default function MyIp({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [info, setInfo] = useState<IpInfo | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch('/api/ip', { headers: { accept: 'application/json' }, cache: 'no-store' })
      .then(async res => {
        const body = parseIpInfo(res.ok ? await res.json() : null);
        if (!body) throw new Error('bad answer');
        if (alive) { setInfo(body); setStatus('ok'); }
      })
      .catch(() => { if (alive) setStatus('error'); });
    return () => { alive = false; };
  }, [attempt]);

  const again = () => { setStatus('loading'); setAttempt(a => a + 1); };
  const rows = info ? infoRows(info, lang) : [];
  const full = info?.kind === 'IPv6' ? expandIPv6(info.ip) : null;
  const prefix = info?.kind === 'IPv6' ? ipv6Prefix64(info.ip) : null;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      {status === 'loading' && !info && <p className="text-sm text-muted-foreground">{t.loading}</p>}
      {status === 'error' && (
        <div className="space-y-2">
          <Alert variant="error">{t.error}</Alert>
          <Button variant="secondary" onClick={again}><RefreshCw className="h-4 w-4" />{t.refresh}</Button>
        </div>
      )}

      {info && status !== 'error' && (
        <>
          <div className="border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
            <div className="text-xs font-bold uppercase tracking-wide">{t.yourIp}</div>
            <div data-testid="ip-address" className="break-all font-mono text-2xl font-black sm:text-4xl">{info.ip}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
              <span data-testid="ip-kind" className="border-2 border-border bg-background px-1.5 py-0.5 font-bold text-foreground">{info.kind}</span>
              <span>{info.kind === 'IPv4' ? t.v4 : info.kind === 'IPv6' ? t.v6 : t.unknown}</span>
            </div>
            {full && (
              <dl className="mt-2 space-y-1 text-xs">
                <div><dt className="inline font-semibold">{t.full}: </dt><dd className="inline break-all font-mono">{full}</dd></div>
                {prefix && <div><dt className="inline font-semibold">{t.prefix}: </dt><dd className="inline break-all font-mono">{prefix}</dd></div>}
              </dl>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <CopyButton value={info.ip} label={t.copy} />
            <Button variant="secondary" onClick={again} disabled={status === 'loading'}><RefreshCw className="h-4 w-4" />{t.refresh}</Button>
          </div>

          {rows.length > 0 && (
            <div className="overflow-x-auto border-2 border-border">
              <table className="w-full text-left text-sm" data-testid="ip-facts">
                <tbody>
                  {rows.map(r => (
                    <tr key={r.key} className="border-t border-border first:border-t-0">
                      <th scope="row" className="w-2/5 bg-muted p-2 text-xs font-semibold">{t.labels[r.key]}</th>
                      <td className="break-words p-2">{r.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-muted-foreground">{t.approx}</p>
        </>
      )}

      <p className="text-xs text-muted-foreground">{t.privacy}</p>
    </div>
  );
}
