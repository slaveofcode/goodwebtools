import { useEffect, useRef, useState } from 'react';
import { KeyRound, Download, X } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TextArea } from '@/components/ui/TextArea';
import { UnkernelInfo } from '@/components/unkernel/UnkernelInfo';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { downloadService } from '@/services/download.service';
import { checkInputSize, safeName, stderrTail } from '@/services/unkernel/engine.lib';
import type { EngineProgress } from '@/services/unkernel/engine';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import {
  GPG_COPY, GPG_EXIT_MANY_KEYS, GPG_EXIT_NO_VALID_SIG, GPG_EXIT_NOT_CLEARSIGNED, GPG_SCRIPT, GPG_SCRIPT_NAME, decryptedName, encryptedName, gpgRunArgs, gpgUid, gpgVerifyStatus,
  type GpgOp, type GpgOpts,
} from '@/tools/dev/gpg.lib';
import type { Lang } from '@/i18n/config';

type Tab = 'gen' | 'encrypt' | 'decrypt' | 'sign' | 'verify';
type Mode = 'text' | 'file';
type Out = { name: string; blob: Blob };

const TABS: Tab[] = ['gen', 'encrypt', 'decrypt', 'sign', 'verify'];
const enc = new TextEncoder();
const dec = new TextDecoder();
const field = 'block w-full border-2 border-border bg-background px-2 py-1.5 text-sm font-normal';

export default function GpgTool({ lang = 'en' }: { lang?: Lang }) {
  const t = GPG_COPY[lang] ?? GPG_COPY.en;
  const support = useUnkernelSupport();
  const [tab, setTab] = useState<Tab>('gen');
  const [running, setRunning] = useState(false);
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [error, setError] = useState('');
  const [stderr, setStderr] = useState('');
  const [status, setStatus] = useState('');
  const abort = useRef<AbortController | null>(null);

  // Generate
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [genPass, setGenPass] = useState('');
  const [genRes, setGenRes] = useState<{ fpr: string; pub: string; sec: string } | null>(null);
  // Encrypt
  const [encKey, setEncKey] = useState('');
  const [encMode, setEncMode] = useState<Mode>('text');
  const [encText, setEncText] = useState('');
  const [encFile, setEncFile] = useState<File | null>(null);
  const [encRes, setEncRes] = useState<{ text?: string; file?: Out } | null>(null);
  // Decrypt
  const [decKey, setDecKey] = useState('');
  const [decPass, setDecPass] = useState('');
  const [decMode, setDecMode] = useState<Mode>('text');
  const [decText, setDecText] = useState('');
  const [decFile, setDecFile] = useState<File | null>(null);
  const [decRes, setDecRes] = useState<{ text?: string; file?: Out } | null>(null);
  // Sign
  const [signKey, setSignKey] = useState('');
  const [signPass, setSignPass] = useState('');
  const [signText, setSignText] = useState('');
  const [signRes, setSignRes] = useState<string | null>(null);
  // Verify
  const [verKey, setVerKey] = useState('');
  const [verText, setVerText] = useState('');
  const [verRes, setVerRes] = useState<{ signed: string; log: string } | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const blocked = support !== null && !support.ok;
  const pct = progress ? bootPercent(progress) : null;

  const switchTab = (next: Tab) => {
    if (running) return;
    // Secret material is not kept longer than needed: leaving a tab wipes keys and passphrases.
    setGenRes(null); setGenPass(''); setDecKey(''); setDecPass(''); setSignKey(''); setSignPass(''); setSignRes(null); setDecRes(null);
    setTab(next); setError(''); setStderr(''); setStatus('');
  };

  /** One run of the shipped script. User values only travel as file contents. */
  const exec = async (
    op: GpgOp, o: GpgOpts, files: Record<string, Uint8Array>, outputs: string[], fail: string, ok: string,
    then: (f: Record<string, Uint8Array>, stderr: string) => boolean,
    /** A more specific message for a failure (by the script's exit code), if any. */
    failFor?: (exitCode: number) => string | undefined,
  ) => {
    const ac = new AbortController();
    abort.current = ac;
    setError(''); setStderr(''); setStatus(''); setProgress(null);
    setRunning(true); setWorking(false);
    try {
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ signal: ac.signal, onProgress: p => { if (!ac.signal.aborted) setProgress(p); } });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      setWorking(true);
      const r = await runOrThrow(engine, 'sh', gpgRunArgs(op, o), {
        files: { [GPG_SCRIPT_NAME]: enc.encode(GPG_SCRIPT), ...files }, outputs, signal: ac.signal,
      });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      if (then(r.files, r.stderr)) setStatus(ok);
    } catch (e) {
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') { setStatus(t.cancelled); return; }
      const code = (e as { exitCode?: number }).exitCode;
      setError((code !== undefined && failFor?.(code)) || fail);
      const tail = (e as { stderrTail?: string }).stderrTail;
      setStderr(tail ?? stderrTail((e as Error).message || String(e)));
    } finally {
      if (abort.current === ac) abort.current = null;
      setRunning(false); setWorking(false);
    }
  };

  const noOutput = () => { setError(t.noOutput); return false; };
  const bytesOf = (f: Record<string, Uint8Array>, n: string) => f[n] && f[n].length > 0 ? f[n] : null;

  const generate = async () => {
    const u = gpgUid(name, email);
    if (!u.ok) { setError(u.reason === 'name' ? t.badName : t.badEmail); setStderr(''); return; }
    const pass = genPass;
    setGenPass(''); setGenRes(null);
    await exec('gen', {}, { 'uid.txt': enc.encode(u.uid), 'pass.txt': enc.encode(pass) }, ['pub.asc', 'sec.asc', 'fpr.txt'], t.failedGen, t.doneGen, f => {
      const pub = bytesOf(f, 'pub.asc'); const sec = bytesOf(f, 'sec.asc'); const fpr = bytesOf(f, 'fpr.txt');
      if (!pub || !sec || !fpr) return noOutput();
      setGenRes({ fpr: dec.decode(fpr).trim(), pub: dec.decode(pub), sec: dec.decode(sec) });
      return true;
    });
  };

  const readInput = async (mode: Mode, text: string, file: File | null): Promise<Uint8Array | null> => {
    if (mode === 'text') {
      if (!text) { setError(t.needInput); setStderr(''); return null; }
      return enc.encode(text);
    }
    if (!file) { setError(t.needInput); setStderr(''); return null; }
    if (checkInputSize(file.size, isMobileDevice())) { setError(t.tooLarge); setStderr(''); return null; }
    return new Uint8Array(await file.arrayBuffer());
  };

  const encrypt = async () => {
    if (!encKey.trim()) { setError(t.needKey); setStderr(''); return; }
    const input = await readInput(encMode, encText, encFile);
    if (!input) return;
    setEncRes(null);
    const isText = encMode === 'text';
    await exec('encrypt', { armor: isText }, { 'pub.asc': enc.encode(encKey), 'in.bin': input }, ['out.bin'], t.failedEncrypt, t.doneEncrypt, f => {
      const out = bytesOf(f, 'out.bin');
      if (!out) return noOutput();
      if (isText) setEncRes({ text: dec.decode(out) });
      else setEncRes({ file: { name: encryptedName(safeName(encFile!.name)), blob: new Blob([out as BlobPart], { type: 'application/pgp-encrypted' }) } });
      return true;
    }, code => (code === GPG_EXIT_MANY_KEYS ? t.oneKeyOnly : undefined));
  };

  const decrypt = async () => {
    if (!decKey.trim()) { setError(t.needKey); setStderr(''); return; }
    const input = await readInput(decMode, decText, decFile);
    if (!input) return;
    const pass = decPass;
    setDecPass(''); setDecRes(null);
    const isText = decMode === 'text';
    await exec('decrypt', {}, { 'sec.asc': enc.encode(decKey), 'in.bin': input, 'pass.txt': enc.encode(pass) }, ['out.bin'], t.failedDecrypt, t.doneDecrypt, f => {
      const out = f['out.bin'];
      if (!out) return noOutput();
      if (isText) setDecRes({ text: dec.decode(out) });
      else setDecRes({ file: { name: decryptedName(safeName(decFile!.name)), blob: new Blob([out as BlobPart], { type: 'application/octet-stream' }) } });
      return true;
    });
  };

  const sign = async () => {
    if (!signKey.trim()) { setError(t.needKey); setStderr(''); return; }
    if (!signText) { setError(t.needInput); setStderr(''); return; }
    const pass = signPass;
    setSignPass(''); setSignRes(null);
    await exec('sign', {}, { 'sec.asc': enc.encode(signKey), 'msg.txt': enc.encode(signText), 'pass.txt': enc.encode(pass) }, ['out.asc'], t.failedSign, t.doneSign, f => {
      const out = bytesOf(f, 'out.asc');
      if (!out) return noOutput();
      setSignRes(dec.decode(out));
      return true;
    });
  };

  const verify = async () => {
    if (!verKey.trim()) { setError(t.needKey); setStderr(''); return; }
    if (!verText.trim()) { setError(t.needInput); setStderr(''); return; }
    setVerRes(null);
    // The script accepts one clear-signed message only if gpg's status shows exactly one good,
    // valid signature; the page checks status.txt again and shows only verified.txt (the signed
    // content), so neither unsigned data nor text added around the block can pass as signed.
    await exec('verify', {}, { 'pub.asc': enc.encode(verKey), 'signed.asc': enc.encode(verText) }, ['verified.txt', 'status.txt'], t.failedVerify, t.doneVerify, (f, err) => {
      const status = f['status.txt'];
      if (!status || !gpgVerifyStatus(dec.decode(status)).ok) { setError(t.noValidSig); setStderr(err.trim()); return false; }
      const signed = f['verified.txt'];
      if (!signed) return noOutput();
      setVerRes({ signed: dec.decode(signed), log: err.trim() });
      return true;
    }, code => (code === GPG_EXIT_NO_VALID_SIG ? t.noValidSig
      : code === GPG_EXIT_NOT_CLEARSIGNED ? t.oneSignedBlock
      : code === GPG_EXIT_MANY_KEYS ? t.oneSignerKey : undefined));
  };

  const save = async (n: string, blob: Blob) => {
    try { await downloadService.download(blob, n); }
    catch (e) { setError((e as Error).message || String(e)); }
  };
  const saveText = (n: string, text: string) => save(n, new Blob([text], { type: 'text/plain' }));

  const labels: Record<Tab, string> = { gen: t.tabGen, encrypt: t.tabEncrypt, decrypt: t.tabDecrypt, sign: t.tabSign, verify: t.tabVerify };

  const modeSwitch = (mode: Mode, set: (m: Mode) => void, id: string) => (
    <div className="flex gap-2" role="group" aria-label={t.modeText + ' / ' + t.modeFile}>
      {(['text', 'file'] as const).map(m => (
        <Button key={m} variant={mode === m ? 'primary' : 'secondary'} aria-pressed={mode === m} disabled={running} onClick={() => set(m)} data-testid={`${id}-${m}`}>
          {m === 'text' ? t.modeText : t.modeFile}
        </Button>
      ))}
    </div>
  );

  const filePick = (file: File | null, set: (f: File | null) => void, id: string) => (
    <div className="space-y-2">
      <Dropzone onDrop={fs => { const f = fs[0]; if (f) { set(f); setError(''); setStderr(''); } }} multiple={false}>
        <p className="text-sm font-bold">{t.dropFile}</p>
      </Dropzone>
      {file && <p className="break-all text-sm font-bold" data-testid={`${id}-file`}>{file.name}</p>}
    </div>
  );

  const textResult = (value: string, id: string, label: string, fileName?: string) => (
    <div className="space-y-2">
      <TextArea label={label} readOnly value={value} rows={6} data-testid={id} />
      <div className="flex flex-wrap gap-2">
        <CopyButton value={value} label={t.copy} />
        {fileName && <Button variant="secondary" onClick={() => saveText(fileName, value)}><Download className="h-4 w-4" aria-hidden="true" /> {t.downloadAs(fileName)}</Button>}
      </div>
    </div>
  );

  const fileResult = (o: Out) => (
    <Button onClick={() => save(o.name, o.blob)}><Download className="h-4 w-4" aria-hidden="true" /> {t.downloadAs(o.name)}</Button>
  );

  const passField = (label: string, value: string, set: (v: string) => void, id: string, help?: string) => (
    <label className="block space-y-1 text-sm font-bold">
      <span className="block">{label}</span>
      <input type="password" autoComplete="off" value={value} onChange={e => set(e.target.value)} disabled={running} data-testid={id} className={field} />
      {help && <span className="block text-xs font-normal text-muted-foreground">{help}</span>}
    </label>
  );

  const keyField = (label: string, help: string, value: string, set: (v: string) => void, id: string) => (
    <div className="space-y-1">
      <TextArea label={label} value={value} onChange={e => set(e.target.value)} rows={5} disabled={running} data-testid={id} />
      <p className="text-xs text-muted-foreground">{help}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="gpg-tool" />
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <p className="border-2 border-border bg-surface p-2 text-xs font-bold">{t.keysNotKept}</p>

      <div className="flex flex-wrap gap-2" role="group" aria-label="PGP">
        {TABS.map(x => (
          <Button key={x} variant={tab === x ? 'primary' : 'secondary'} aria-pressed={tab === x} disabled={running} onClick={() => switchTab(x)} data-testid={`gpg-tab-${x}`}>
            {labels[x]}
          </Button>
        ))}
      </div>

      <div className="space-y-3 border-2 border-border p-3">
        {tab === 'gen' && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-bold">
                <span className="block">{t.name}</span>
                <input value={name} onChange={e => setName(e.target.value)} disabled={running} autoComplete="off" data-testid="gpg-name" className={field} />
              </label>
              <label className="block space-y-1 text-sm font-bold">
                <span className="block">{t.email}</span>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} disabled={running} autoComplete="off" data-testid="gpg-email" className={field} />
              </label>
            </div>
            {passField(t.passphraseOptional, genPass, setGenPass, 'gpg-gen-pass', t.passphraseHelp)}
            <Button onClick={generate} disabled={running || blocked} data-testid="gpg-run"><KeyRound className="h-4 w-4" aria-hidden="true" /> {t.generate}</Button>
            {genRes && (
              <div className="space-y-3">
                <p className="break-all text-sm"><span className="font-bold">{t.fingerprint}:</span> <code data-testid="gpg-fpr">{genRes.fpr}</code></p>
                {textResult(genRes.pub, 'gpg-pub', t.publicKey, 'public-key.asc')}
                {textResult(genRes.sec, 'gpg-sec', t.secretKey, 'secret-key.asc')}
                <p className="text-xs font-bold">{t.secretWarning}</p>
              </div>
            )}
          </>
        )}

        {tab === 'encrypt' && (
          <>
            {keyField(t.recipientKey, t.recipientHelp, encKey, setEncKey, 'gpg-enc-key')}
            {modeSwitch(encMode, setEncMode, 'gpg-enc-mode')}
            {encMode === 'text'
              ? <TextArea label={t.plaintext} value={encText} onChange={e => setEncText(e.target.value)} rows={5} disabled={running} data-testid="gpg-enc-text" />
              : filePick(encFile, setEncFile, 'gpg-enc')}
            <Button onClick={encrypt} disabled={running || blocked} data-testid="gpg-run"><KeyRound className="h-4 w-4" aria-hidden="true" /> {t.encrypt}</Button>
            {encRes?.text !== undefined && textResult(encRes.text, 'gpg-enc-out', t.ciphertext)}
            {encRes?.file && fileResult(encRes.file)}
          </>
        )}

        {tab === 'decrypt' && (
          <>
            {keyField(t.yourSecretKey, t.secretHelp, decKey, setDecKey, 'gpg-dec-key')}
            {passField(t.passphraseOptional, decPass, setDecPass, 'gpg-dec-pass')}
            {modeSwitch(decMode, setDecMode, 'gpg-dec-mode')}
            {decMode === 'text'
              ? <TextArea label={t.ciphertext} value={decText} onChange={e => setDecText(e.target.value)} rows={5} disabled={running} data-testid="gpg-dec-text" />
              : filePick(decFile, setDecFile, 'gpg-dec')}
            <Button onClick={decrypt} disabled={running || blocked} data-testid="gpg-run"><KeyRound className="h-4 w-4" aria-hidden="true" /> {t.decrypt}</Button>
            {decRes?.text !== undefined && textResult(decRes.text, 'gpg-dec-out', t.plaintext)}
            {decRes?.file && fileResult(decRes.file)}
          </>
        )}

        {tab === 'sign' && (
          <>
            {keyField(t.yourSecretKey, t.secretHelp, signKey, setSignKey, 'gpg-sign-key')}
            {passField(t.passphraseOptional, signPass, setSignPass, 'gpg-sign-pass')}
            <TextArea label={t.message} value={signText} onChange={e => setSignText(e.target.value)} rows={5} disabled={running} data-testid="gpg-sign-text" />
            <Button onClick={sign} disabled={running || blocked} data-testid="gpg-run"><KeyRound className="h-4 w-4" aria-hidden="true" /> {t.sign}</Button>
            {signRes !== null && textResult(signRes, 'gpg-sign-out', t.signedOutput, 'signed-message.asc')}
          </>
        )}

        {tab === 'verify' && (
          <>
            {keyField(t.signerPublicKey, t.recipientHelp, verKey, setVerKey, 'gpg-ver-key')}
            <TextArea label={t.signedMessage} value={verText} onChange={e => setVerText(e.target.value)} rows={6} disabled={running} data-testid="gpg-ver-text" />
            <Button onClick={verify} disabled={running || blocked} data-testid="gpg-run"><KeyRound className="h-4 w-4" aria-hidden="true" /> {t.verify}</Button>
            {verRes !== null && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold">{t.signedText}</p>
                  <p className="text-xs text-muted-foreground">{t.signedTextHelp}</p>
                  <pre data-testid="gpg-ver-signed" className="overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-background p-2 text-sm">{verRes.signed}</pre>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold">{t.gpgOutput}</p>
                  <pre data-testid="gpg-ver-out" className="overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-muted p-2 text-xs">{verRes.log}</pre>
                </div>
              </div>
            )}
          </>
        )}

        {running && (
          <div className="space-y-2">
            {!working && pct !== null && progress?.phase === 'image'
              ? <ProgressBar percent={pct} label={t.downloading(Math.round(pct))} />
              : <p className="text-sm font-bold uppercase tracking-wide">{working ? (tab === 'gen' ? t.generating : t.working) : t.starting}</p>}
            <Button variant="secondary" onClick={() => abort.current?.abort()}><X className="h-4 w-4" aria-hidden="true" /> {t.cancel}</Button>
          </div>
        )}
      </div>

      <p role="status" aria-live="polite" data-testid="gpg-status" className="text-sm">{status}</p>

      {error && (
        <Alert variant="error">
          <p>{error}</p>
          {stderr && (
            <>
              <p className="mt-2 text-xs font-bold">{t.gpgOutput}</p>
              <pre data-testid="gpg-stderr" className="mt-1 overflow-auto whitespace-pre-wrap break-words text-xs">{stderr}</pre>
            </>
          )}
        </Alert>
      )}
    </div>
  );
}
