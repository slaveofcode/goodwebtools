import { useRef, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import {
  answerKey, formatTtl, normalizeDomain, propagationTargets, ptrName, queryDoh, RECORD_TYPES,
  type QueryResult, type RecordType, type Target,
} from '@/tools/network/dns.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    intro: 'Look up the DNS records of a domain and check whether the change you made has reached resolvers around the world. Type an IP address instead to see its reverse DNS (PTR) name.',
    domain: 'Domain or IP address', type: 'Record type', lookup: 'Look up', looking: 'Looking up…',
    empty: 'Type a domain name such as example.com, or an IP address.',
    invalid: 'That doesn’t look like a domain name or an IP address.',
    reverse: (ip: string, n: string) => `${ip} is an IP address, so its reverse DNS name (PTR) is looked up: ${n}`,
    records: 'Records from Cloudflare (1.1.1.1)', typeCol: 'Type', name: 'Name', ttl: 'TTL', data: 'Value',
    none: (type: string) => `No ${type} records.`, nxdomain: 'This domain does not exist (NXDOMAIN).',
    failed: 'Lookup failed', rcode: (c: string) => `The resolver answered ${c}.`,
    dnssec: 'DNSSEC validated', propagation: 'Propagation', resolver: 'Resolver', answer: 'Answer', result: 'Result',
    cloudflare: 'Cloudflare 1.1.1.1', google: 'Google 8.8.8.8', near: (r: string) => `Google, as seen from ${r}`,
    same: 'Same', differs: 'Different', pending: 'Asking…', more: (n: number) => `+${n} more`,
    errors: { timeout: 'No answer in time', http: 'Resolver error', bad: 'Unreadable answer', network: 'Could not reach the resolver' },
    allSame: 'Every resolver gives the same answer.',
    someDiffer: 'Resolvers disagree. If you changed this record recently, wait for the old TTL to run out; answers that depend on location (CDNs, geo DNS) also differ by design.',
    ecsNote: 'Region rows ask Google with a sample network from that place (EDNS client subnet). Cloudflare does not use client subnets, so it has one row.',
    privacy: 'Your browser sends the name you look up straight to Cloudflare (cloudflare-dns.com) and Google (dns.google) over encrypted DNS-over-HTTPS. This site’s server is not involved and nothing is stored.',
  },
  id: {
    intro: 'Cek record DNS sebuah domain dan pastikan perubahan yang Anda buat sudah sampai ke resolver di berbagai negara. Ketik alamat IP untuk melihat nama reverse DNS (PTR)-nya.',
    domain: 'Domain atau alamat IP', type: 'Jenis record', lookup: 'Cek', looking: 'Mengecek…',
    empty: 'Ketik nama domain seperti contoh.co.id, atau alamat IP.',
    invalid: 'Itu sepertinya bukan nama domain atau alamat IP.',
    reverse: (ip: string, n: string) => `${ip} adalah alamat IP, jadi yang dicek adalah nama reverse DNS (PTR)-nya: ${n}`,
    records: 'Record dari Cloudflare (1.1.1.1)', typeCol: 'Jenis', name: 'Nama', ttl: 'TTL', data: 'Nilai',
    none: (type: string) => `Tidak ada record ${type}.`, nxdomain: 'Domain ini tidak ada (NXDOMAIN).',
    failed: 'Pengecekan gagal', rcode: (c: string) => `Resolver menjawab ${c}.`,
    dnssec: 'Tervalidasi DNSSEC', propagation: 'Propagasi', resolver: 'Resolver', answer: 'Jawaban', result: 'Hasil',
    cloudflare: 'Cloudflare 1.1.1.1', google: 'Google 8.8.8.8', near: (r: string) => `Google, dilihat dari ${r}`,
    same: 'Sama', differs: 'Berbeda', pending: 'Menanyakan…', more: (n: number) => `+${n} lainnya`,
    errors: { timeout: 'Tidak ada jawaban tepat waktu', http: 'Resolver error', bad: 'Jawaban tidak terbaca', network: 'Resolver tidak bisa dihubungi' },
    allSame: 'Semua resolver memberi jawaban yang sama.',
    someDiffer: 'Jawaban resolver berbeda. Kalau Anda baru mengubah record ini, tunggu sampai TTL lama habis; jawaban yang bergantung lokasi (CDN, geo DNS) memang bisa berbeda.',
    ecsNote: 'Baris per negara menanyakan Google dengan contoh jaringan dari negara itu (EDNS client subnet). Cloudflare tidak memakai client subnet, jadi hanya satu baris.',
    privacy: 'Browser Anda mengirim nama yang dicek langsung ke Cloudflare (cloudflare-dns.com) dan Google (dns.google) lewat DNS-over-HTTPS yang terenkripsi. Server situs ini tidak terlibat dan tidak ada yang disimpan.',
  },
};

type Row = QueryResult | 'pending';

const shortList = (items: string[], more: (n: number) => string) =>
  (items.length > 4 ? [...items.slice(0, 3), more(items.length - 3)] : items).join('\n');

export default function DnsLookup({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [input, setInput] = useState('');
  const [type, setType] = useState<RecordType>('A');
  const [error, setError] = useState('');
  const [query, setQuery] = useState<{ name: string; type: RecordType; ip?: string; targets: Target[] } | null>(null);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const run = useRef(0);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const n = normalizeDomain(input);
    if (!n.ok) { setError(n.error === 'empty' ? t.empty : t.invalid); return; }
    setError('');
    const isIp = n.kind === 'ip';
    const name = isIp ? ptrName(n.name)! : n.name;
    const qType: RecordType = isIp ? 'PTR' : type;
    const targets = propagationTargets(name, qType);
    const id = ++run.current;
    setQuery({ name, type: qType, ip: isIp ? n.name : undefined, targets });
    setRows(Object.fromEntries(targets.map(x => [x.id, 'pending' as Row])));
    for (const target of targets) {
      void queryDoh(target.url).then(r => { if (run.current === id) setRows(prev => ({ ...prev, [target.id]: r })); });
    }
  };

  const main = query ? rows.cloudflare : undefined;
  const keys = query ? query.targets.map(x => rows[x.id]).filter((r): r is Extract<QueryResult, { ok: true }> => !!r && r !== 'pending' && r.ok).map(r => answerKey(r.answer, query.type)) : [];
  const counts = new Map<string, number>();
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  const majority = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const done = !!query && query.targets.every(x => rows[x.id] && rows[x.id] !== 'pending');
  const busy = !!query && !done;
  const label = (x: Target) => x.region ? t.near(lang === 'id' ? x.region.idn : x.region.en) : x.resolver === 'cloudflare' ? t.cloudflare : t.google;
  const cell = 'p-2 align-top';

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <div className="space-y-1 text-sm">
          <label htmlFor="dns-name" className="block font-semibold">{t.domain}</label>
          <input id="dns-name" value={input} onChange={e => setInput(e.target.value)} placeholder="example.com"
            autoCapitalize="none" autoComplete="off" spellCheck={false} inputMode="url"
            className="w-full border-2 border-border bg-muted p-2 font-mono" />
        </div>
        <div className="space-y-1 text-sm">
          <label htmlFor="dns-type" className="block font-semibold">{t.type}</label>
          <select id="dns-type" value={type} onChange={e => setType(e.target.value as RecordType)} className="w-full border-2 border-border bg-background px-2 py-2">
            {Object.keys(RECORD_TYPES).map(k => <option key={k} value={k}>{k}</option>)}
          </select>
        </div>
        <Button type="submit" disabled={busy}><Search className="h-4 w-4" />{busy ? t.looking : t.lookup}</Button>
      </form>

      {error && <Alert variant="error">{error}</Alert>}
      {query?.ip && <p className="break-all text-xs text-muted-foreground" data-testid="dns-reverse">{t.reverse(query.ip, query.name)}</p>}

      {query && main && main !== 'pending' && (
        <section className="space-y-2" data-testid="dns-records">
          <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold">
            {t.records}
            {main.ok && main.answer.dnssec && <span className="border-2 border-border bg-green-400 px-1.5 text-xs text-black">{t.dnssec}</span>}
          </h3>
          {!main.ok ? <Alert variant="error">{t.failed}: {t.errors[main.error]}</Alert>
            : main.answer.rcode === 'NXDOMAIN' ? <p className="text-sm">{t.nxdomain}</p>
            : main.answer.rcode !== 'NOERROR' ? <p className="text-sm">{t.rcode(main.answer.rcode)}</p>
            : main.answer.answers.length === 0 ? <p className="text-sm">{t.none(query.type)}</p>
            : (
              <div className="overflow-x-auto border-2 border-border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted text-xs"><tr><th className="p-2">{t.name}</th><th className="p-2">{t.typeCol}</th><th className="p-2">{t.ttl}</th><th className="p-2">{t.data}</th></tr></thead>
                  <tbody>
                    {main.answer.answers.map((r, i) => (
                      <tr key={i} className="border-t border-border">
                        <td className={`${cell} break-all font-mono text-xs`}>{r.name}</td>
                        <td className={`${cell} font-bold`}>{r.type}</td>
                        <td className={`${cell} whitespace-nowrap tabular-nums`} title={`${r.ttl} s`}>{formatTtl(r.ttl)}</td>
                        <td className={`${cell} break-all font-mono text-xs`}>{r.data}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </section>
      )}

      {query && (
        <section className="space-y-2">
          <h3 className="text-sm font-bold">{t.propagation} · {query.type}</h3>
          <div className="overflow-x-auto border-2 border-border">
            <table className="w-full text-left text-sm" data-testid="dns-propagation">
              <thead className="bg-muted text-xs"><tr><th className="p-2">{t.resolver}</th><th className="p-2">{t.answer}</th><th className="p-2">{t.result}</th></tr></thead>
              <tbody>
                {query.targets.map(x => {
                  const r = rows[x.id];
                  let answer = t.pending, verdict = '', ttl = '';
                  if (r && r !== 'pending') {
                    if (!r.ok) answer = t.errors[r.error];
                    else {
                      const recs = r.answer.answers.filter(a => a.type === query.type);
                      answer = r.answer.rcode !== 'NOERROR' ? r.answer.rcode : recs.length ? shortList(recs.map(a => a.data).sort(), t.more) : t.none(query.type);
                      ttl = recs.length ? formatTtl(Math.min(...recs.map(a => a.ttl))) : '';
                      verdict = answerKey(r.answer, query.type) === majority ? t.same : t.differs;
                    }
                  }
                  return (
                    <tr key={x.id} data-target={x.id} className="border-t border-border">
                      <td className={`${cell} w-28 text-xs font-semibold sm:w-56`}>{label(x)}</td>
                      <td className={`${cell} whitespace-pre-line font-mono text-xs [overflow-wrap:anywhere]`}>{answer}{ttl && <span className="block font-sans text-muted-foreground">TTL {ttl}</span>}</td>
                      <td className={`${cell} w-px whitespace-nowrap`}>{verdict && <span className={`border-2 border-border px-1.5 text-xs font-bold text-black ${verdict === t.same ? 'bg-green-400' : 'bg-yellow-300'}`}>{verdict}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {done && keys.length > 1 && <p data-testid="dns-verdict" className="text-sm font-medium">{counts.size === 1 ? t.allSame : t.someDiffer}</p>}
          <p className="text-xs text-muted-foreground">{t.ecsNote}</p>
        </section>
      )}

      <p className="text-xs text-muted-foreground">{t.privacy}</p>
    </div>
  );
}
