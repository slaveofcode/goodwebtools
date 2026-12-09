import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Download, X } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TextArea } from '@/components/ui/TextArea';
import { UnkernelInfo } from '@/components/unkernel/UnkernelInfo';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { downloadService } from '@/services/download.service';
import { stderrTail } from '@/services/unkernel/engine.lib';
import type { EngineProgress, RunResult } from '@/services/unkernel/engine';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import {
  OPENSSL_COPY, KEY_TYPES, DEFAULT_DAYS, KEY_FILE, CSR_FILE, CERT_FILE, IN_FILE,
  cleanStderr, csrArgs, decodeArgs, detectPemKind, looksLikePem, selfSignedArgs, validateRequest,
  type KeyType, type RequestField, type RequestOpts,
} from '@/tools/dev/openssl.lib';
import type { Lang } from '@/i18n/config';

type Tab = 'csr' | 'self' | 'decode';
type Made = { key: string; pem: string };

const TABS: Tab[] = ['csr', 'self', 'decode'];
const enc = new TextEncoder();
const dec = new TextDecoder();
const field = 'block w-full border-2 border-border bg-background px-2 py-1.5 text-sm font-normal';
const MAX_DECODE_BYTES = 1_000_000;

export default function OpensslTool({ lang = 'en' }: { lang?: Lang }) {
  const t = OPENSSL_COPY[lang] ?? OPENSSL_COPY.en;
  const support = useUnkernelSupport();
  const [tab, setTab] = useState<Tab>('csr');
  const [running, setRunning] = useState(false);
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [error, setError] = useState('');
  const [stderr, setStderr] = useState('');
  const [status, setStatus] = useState('');
  const abort = useRef<AbortController | null>(null);

  const [cn, setCn] = useState('');
  const [sans, setSans] = useState('');
  const [org, setOrg] = useState('');
  const [country, setCountry] = useState('');
  const [keyType, setKeyType] = useState<KeyType>('ec-p256');
  const [days, setDays] = useState(String(DEFAULT_DAYS));
  const [made, setMade] = useState<Made | null>(null);

  const [pasted, setPasted] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [decoded, setDecoded] = useState<string | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const blocked = support !== null && !support.ok;
  const pct = progress ? bootPercent(progress) : null;
  const badMsg: Record<RequestField, string> = { cn: t.badCn, san: t.badSan, org: t.badOrg, country: t.badCountry, key: t.badCn, days: t.badDays };

  const switchTab = (next: Tab) => {
    if (running) return;
    // The private key is not kept longer than needed: leaving a tab wipes it.
    setMade(null); setDecoded(null);
    setTab(next); setError(''); setStderr(''); setStatus('');
  };

  const exec = async (args: string[], files: Record<string, Uint8Array>, outputs: string[], fail: string, ok: string, then: (r: RunResult) => boolean) => {
    const ac = new AbortController();
    abort.current = ac;
    setError(''); setStderr(''); setStatus(''); setProgress(null);
    setRunning(true); setWorking(false);
    try {
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ signal: ac.signal, onProgress: p => { if (!ac.signal.aborted) setProgress(p); } });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      setWorking(true);
      const r = await runOrThrow(engine, 'openssl', args, { files, outputs, signal: ac.signal });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      if (then(r)) setStatus(ok);
    } catch (e) {
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') { setStatus(t.cancelled); return; }
      setError(fail);
      const tail = (e as { stderrTail?: string }).stderrTail;
      setStderr(stderrTail(cleanStderr(tail ?? ((e as Error).message || String(e)))));
    } finally {
      if (abort.current === ac) abort.current = null;
      setRunning(false); setWorking(false);
    }
  };

  const text = (f: Record<string, Uint8Array>, n: string) => (f[n] && f[n].length > 0 ? dec.decode(f[n]) : null);

  const create = async () => {
    const o: RequestOpts = {
      cn, key: keyType, org, country,
      sans: sans.split(/[\s,]+/).filter(Boolean),
      days: tab === 'self' ? (days.trim() === '' ? NaN : Number(days)) : undefined,
    };
    const c = validateRequest(o);
    if (!c.ok) { setError(badMsg[c.field]); setStderr(''); return; }
    setMade(null);
    const self = tab === 'self';
    const out = self ? CERT_FILE : CSR_FILE;
    await exec(self ? selfSignedArgs(o) : csrArgs(o), {}, [KEY_FILE, out], self ? t.failedSelf : t.failedCsr, self ? t.doneSelf : t.doneCsr, r => {
      const key = text(r.files, KEY_FILE); const pem = text(r.files, out);
      if (!key || !pem) { setError(t.noOutput); return false; }
      setMade({ key, pem });
      return true;
    });
  };

  const decode = async () => {
    let bytes: Uint8Array; let kind: 'cert' | 'csr' | null; let der = false;
    if (file) {
      if (file.size > MAX_DECODE_BYTES) { setError(t.tooLarge); setStderr(''); return; }
      bytes = new Uint8Array(await file.arrayBuffer());
      if (looksLikePem(bytes)) kind = detectPemKind(dec.decode(bytes));
      else { der = true; kind = /\.(csr|req)$/i.test(file.name) ? 'csr' : 'cert'; }
    } else {
      if (!pasted.trim()) { setError(t.needInput); setStderr(''); return; }
      if (pasted.length > MAX_DECODE_BYTES) { setError(t.tooLarge); setStderr(''); return; }
      bytes = enc.encode(pasted); kind = detectPemKind(pasted);
    }
    if (!kind) { setError(t.notCertOrCsr); setStderr(''); return; }
    setDecoded(null);
    await exec(decodeArgs(kind, IN_FILE, der), { [IN_FILE]: bytes }, [], t.failedDecode, t.doneDecode, r => {
      if (!r.stdout.trim()) { setError(t.noOutput); return false; }
      setDecoded(r.stdout);
      return true;
    });
  };

  const save = async (n: string, body: string) => {
    try { await downloadService.download(new Blob([body], { type: 'text/plain' }), n); }
    catch (e) { setError((e as Error).message || String(e)); }
  };

  const labels: Record<Tab, string> = { csr: t.tabCsr, self: t.tabSelf, decode: t.tabDecode };
  const self = tab === 'self';

  const pemBox = (value: string, id: string, label: string, fileName: string) => (
    <div className="space-y-2">
      <TextArea label={label} readOnly value={value} rows={6} data-testid={id} />
      <div className="flex flex-wrap gap-2">
        <CopyButton value={value} label={t.copy} />
        <Button variant="secondary" onClick={() => save(fileName, value)}><Download className="h-4 w-4" aria-hidden="true" /> {t.downloadAs(fileName)}</Button>
      </div>
    </div>
  );

  const input = (label: string, value: string, set: (v: string) => void, id: string, help?: string, extra?: Record<string, string>) => (
    <label className="block space-y-1 text-sm font-bold">
      <span className="block">{label}</span>
      <input value={value} onChange={e => set(e.target.value)} disabled={running} autoComplete="off" spellCheck={false} data-testid={id} className={field} {...extra} />
      {help && <span className="block text-xs font-normal text-muted-foreground">{help}</span>}
    </label>
  );

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="openssl-tool" />
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <p className="border-2 border-border bg-surface p-2 text-xs font-bold">{t.keysNotKept}</p>

      <div className="flex flex-wrap gap-2" role="group" aria-label="OpenSSL">
        {TABS.map(x => (
          <Button key={x} variant={tab === x ? 'primary' : 'secondary'} aria-pressed={tab === x} disabled={running} onClick={() => switchTab(x)} data-testid={`ossl-tab-${x}`}>
            {labels[x]}
          </Button>
        ))}
      </div>

      <div className="space-y-3 border-2 border-border p-3">
        {tab !== 'decode' && (
          <>
            {input(t.commonName, cn, setCn, 'ossl-cn', t.commonNameHelp, { placeholder: 'example.com' })}
            <div className="space-y-1">
              <TextArea label={t.sans} value={sans} onChange={e => setSans(e.target.value)} rows={3} disabled={running} data-testid="ossl-sans" />
              <p className="text-xs text-muted-foreground">{t.sansHelp}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {input(t.org, org, setOrg, 'ossl-org')}
              {input(t.country, country, setCountry, 'ossl-country', t.countryHelp)}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-bold">
                <span className="block">{t.keyType}</span>
                <select value={keyType} onChange={e => setKeyType(e.target.value as KeyType)} disabled={running} data-testid="ossl-key" className={field}>
                  {KEY_TYPES.map(k => <option key={k} value={k}>{{ 'ec-p256': t.keyEc, 'rsa-2048': t.keyRsa2048, 'rsa-4096': t.keyRsa4096 }[k]}</option>)}
                </select>
                {keyType === 'rsa-4096' && <span className="block text-xs font-normal text-muted-foreground">{t.slowKey}</span>}
              </label>
              {self && input(t.days, days, setDays, 'ossl-days', t.daysHelp, { inputMode: 'numeric' })}
            </div>
            <Button onClick={create} disabled={running || blocked} data-testid="ossl-run"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> {self ? t.makeSelf : t.makeCsr}</Button>
            {made && (
              <div className="space-y-3">
                {pemBox(made.pem, self ? 'ossl-cert-out' : 'ossl-csr-out', self ? t.certificate : t.csr, self ? 'certificate.crt' : 'request.csr')}
                {pemBox(made.key, 'ossl-key-out', t.privateKey, 'private.key')}
                <p className="text-xs font-bold">{t.privateKeyWarning}</p>
              </div>
            )}
          </>
        )}

        {tab === 'decode' && (
          <>
            <div className="space-y-1">
              <TextArea label={t.pasteLabel} value={pasted} onChange={e => { setPasted(e.target.value); setFile(null); }} rows={7} disabled={running} data-testid="ossl-decode-in" />
              <p className="text-xs text-muted-foreground">{t.pasteHelp}</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-bold">{t.orUpload}</p>
              <Dropzone onDrop={fs => { const f = fs[0]; if (f) { setFile(f); setPasted(''); setError(''); setStderr(''); } }} multiple={false} accept=".pem,.crt,.cer,.csr">
                <p className="text-sm font-bold">{t.dropFile}</p>
              </Dropzone>
              {file && <p className="break-all text-sm font-bold" data-testid="ossl-file">{file.name}</p>}
            </div>
            <Button onClick={decode} disabled={running || blocked} data-testid="ossl-run"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> {t.decode}</Button>
            {decoded !== null && (
              <div className="space-y-2">
                <p className="text-xs font-bold">{t.decoded}</p>
                <pre data-testid="ossl-decoded" className="max-h-96 overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-muted p-2 text-xs">{decoded}</pre>
                <CopyButton value={decoded} label={t.copy} />
              </div>
            )}
          </>
        )}

        {running && (
          <div className="space-y-2">
            {!working && pct !== null && progress?.phase === 'image'
              ? <ProgressBar percent={pct} label={t.downloading(Math.round(pct))} />
              : <p className="text-sm font-bold uppercase tracking-wide">{working ? (tab !== 'decode' && keyType === 'rsa-4096' ? t.workingSlow : t.working) : t.starting}</p>}
            <Button variant="secondary" onClick={() => abort.current?.abort()}><X className="h-4 w-4" aria-hidden="true" /> {t.cancel}</Button>
          </div>
        )}
      </div>

      <p role="status" aria-live="polite" data-testid="ossl-status" className="text-sm">{status}</p>

      {error && (
        <Alert variant="error">
          <p>{error}</p>
          {stderr && (
            <>
              <p className="mt-2 text-xs font-bold">{t.opensslOutput}</p>
              <pre data-testid="ossl-stderr" className="mt-1 overflow-auto whitespace-pre-wrap break-words text-xs">{stderr}</pre>
            </>
          )}
        </Alert>
      )}
    </div>
  );
}
