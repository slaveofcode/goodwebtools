import { useEffect, useRef, useState } from 'react';
import { KeySquare, Download, X, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TextArea } from '@/components/ui/TextArea';
import { UnkernelInfo } from '@/components/unkernel/UnkernelInfo';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { downloadService } from '@/services/download.service';
import { stderrTail } from '@/services/unkernel/engine.lib';
import type { EngineProgress } from '@/services/unkernel/engine';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import {
  SSHKEY_COPY, SSH_KEY_TYPES, fingerprintArgs, keyBase, parseFingerprint, sshKeygenArgs, validateKey,
  type KeyField, type SshKeyType,
} from '@/tools/dev/sshkey.lib';
import type { Lang } from '@/i18n/config';

type Made = { type: SshKeyType; pub: string; priv: string; fpr: string };

const dec = new TextDecoder();
const field = 'block w-full border-2 border-border bg-background px-2 py-1.5 text-sm font-normal';

export default function SshKeygen({ lang = 'en' }: { lang?: Lang }) {
  const t = SSHKEY_COPY[lang] ?? SSHKEY_COPY.en;
  const support = useUnkernelSupport();
  const [type, setType] = useState<SshKeyType>('ed25519');
  const [comment, setComment] = useState('');
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [made, setMade] = useState<Made | null>(null);
  const [running, setRunning] = useState(false);
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [error, setError] = useState('');
  const [stderr, setStderr] = useState('');
  const [status, setStatus] = useState('');
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const blocked = support !== null && !support.ok;
  const pct = progress ? bootPercent(progress) : null;
  const badMsg: Record<KeyField, string> = { comment: t.badComment, short: t.badShort, long: t.badLong, mismatch: t.badMismatch };
  const unprotected = pass === '' && confirm === '';

  const changeType = (next: SshKeyType) => {
    if (running) return;
    // The private key is not kept longer than needed.
    setMade(null); setStatus(''); setError(''); setStderr('');
    setType(next);
  };

  const reset = () => {
    if (running) return;
    setMade(null); setComment(''); setPass(''); setConfirm(''); setStatus(''); setError(''); setStderr('');
  };

  const generate = async () => {
    const c = validateKey({ comment, passphrase: pass, confirm });
    if (!c.ok) { setError(badMsg[c.field]); setStderr(''); return; }
    const secret = pass;
    const kind = type;
    const ac = new AbortController();
    abort.current = ac;
    // Passphrase fields are emptied as soon as the run starts; the value only lives in this closure.
    setPass(''); setConfirm('');
    setMade(null); setError(''); setStderr(''); setStatus(''); setProgress(null);
    setRunning(true); setWorking(false);
    try {
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ signal: ac.signal, onProgress: p => { if (!ac.signal.aborted) setProgress(p); } });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      setWorking(true);
      const base = keyBase(kind);
      const gen = await runOrThrow(engine, 'ssh-keygen', sshKeygenArgs({ type: kind, comment: c.comment, passphrase: secret }), {
        outputs: [base, `${base}.pub`], signal: ac.signal,
      });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const priv = gen.files[base]; const pub = gen.files[`${base}.pub`];
      if (!priv?.length || !pub?.length) { setError(t.noOutput); return; }
      // Each run has a fresh working directory, so the public key goes back in as an input file.
      const fp = await runOrThrow(engine, 'ssh-keygen', fingerprintArgs(kind), { files: { [`${base}.pub`]: pub }, signal: ac.signal });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const fpr = parseFingerprint(fp.stdout);
      if (!fpr) { setError(t.noOutput); return; }
      setMade({ type: kind, pub: dec.decode(pub).trim(), priv: dec.decode(priv), fpr });
      setStatus(t.done);
    } catch (e) {
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') { setStatus(t.cancelled); return; }
      setError(t.failed);
      const raw = (e as { stderrTail?: string }).stderrTail ?? stderrTail((e as Error).message || String(e));
      setStderr(secret ? raw.split(secret).join('…') : raw);
    } finally {
      if (abort.current === ac) abort.current = null;
      setRunning(false); setWorking(false);
    }
  };

  const save = async (name: string, body: string) => {
    // Octet-stream keeps the extensionless names exact (a text/plain blob makes Chromium add .txt).
    try { await downloadService.download(new Blob([body], { type: 'application/octet-stream' }), name); }
    catch (e) { setError((e as Error).message || String(e)); }
  };

  const typeLabel: Record<SshKeyType, string> = { ed25519: t.typeEd, 'rsa-4096': t.typeRsa, ecdsa: t.typeEcdsa };
  const input = (label: string, value: string, set: (v: string) => void, id: string, extra: Record<string, string> = {}, help?: string) => (
    <label className="block space-y-1 text-sm font-bold">
      <span className="block">{label}</span>
      <input value={value} onChange={e => set(e.target.value)} disabled={running} autoComplete="off" spellCheck={false} data-testid={id} className={field} {...extra} />
      {help && <span className="block text-xs font-normal text-muted-foreground">{help}</span>}
    </label>
  );

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="ssh-keygen" />
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <p className="border-2 border-border bg-surface p-2 text-xs font-bold">{t.keysNotKept}</p>

      <div className="space-y-3 border-2 border-border p-3">
        <label className="block space-y-1 text-sm font-bold">
          <span className="block">{t.keyType}</span>
          <select value={type} onChange={e => changeType(e.target.value as SshKeyType)} disabled={running} data-testid="ssh-type" className={field}>
            {SSH_KEY_TYPES.map(k => <option key={k} value={k}>{typeLabel[k]}</option>)}
          </select>
          {type === 'rsa-4096' && <span className="block text-xs font-normal text-muted-foreground">{t.slowKey}</span>}
        </label>
        {input(t.comment, comment, setComment, 'ssh-comment', { placeholder: 'me@example.com' }, t.commentHelp)}
        <div className="grid gap-3 sm:grid-cols-2">
          {input(t.passphrase, pass, setPass, 'ssh-pass', { type: 'password', autoComplete: 'new-password' }, t.passphraseHelp)}
          {input(t.confirm, confirm, setConfirm, 'ssh-confirm', { type: 'password', autoComplete: 'new-password' })}
        </div>
        {unprotected && <p className="text-xs font-bold" data-testid="ssh-nopass">{t.noPassphraseWarning}</p>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={generate} disabled={running || blocked} data-testid="ssh-run"><KeySquare className="h-4 w-4" aria-hidden="true" /> {t.generate}</Button>
          <Button variant="secondary" onClick={reset} disabled={running} data-testid="ssh-reset"><RotateCcw className="h-4 w-4" aria-hidden="true" /> {t.reset}</Button>
        </div>

        {made && (
          <div className="space-y-3">
            <div className="space-y-2">
              <TextArea label={t.publicKey} readOnly value={made.pub} rows={4} data-testid="ssh-pub-out" />
              <div className="flex flex-wrap gap-2">
                <CopyButton value={made.pub} label={t.copy} />
                <Button variant="secondary" onClick={() => save(`${keyBase(made.type)}.pub`, made.pub + '\n')}><Download className="h-4 w-4" aria-hidden="true" /> {t.downloadAs(`${keyBase(made.type)}.pub`)}</Button>
              </div>
            </div>
            <p className="text-sm font-bold">{t.fingerprint}: <code className="break-all font-mono text-xs" data-testid="ssh-fpr">{made.fpr}</code></p>
            <div className="space-y-2">
              <Button variant="secondary" onClick={() => save(keyBase(made.type), made.priv)}><Download className="h-4 w-4" aria-hidden="true" /> {t.downloadAs(keyBase(made.type))}</Button>
              <p className="text-xs font-bold">{t.privateKeyWarning}</p>
            </div>
            <div className="space-y-1 text-sm">
              <p className="font-bold">{t.howToTitle}</p>
              <ol className="list-decimal space-y-1 pl-5 text-muted-foreground" data-testid="ssh-howto">
                {t.howTo.map(s => <li key={s}>{s.replace('{key}', keyBase(made.type))}</li>)}
              </ol>
            </div>
          </div>
        )}

        {running && (
          <div className="space-y-2">
            {!working && pct !== null && progress?.phase === 'image'
              ? <ProgressBar percent={pct} label={t.downloading(Math.round(pct))} />
              : <p className="text-sm font-bold uppercase tracking-wide">{working ? (type === 'rsa-4096' ? t.workingSlow : t.working) : t.starting}</p>}
            <Button variant="secondary" onClick={() => abort.current?.abort()}><X className="h-4 w-4" aria-hidden="true" /> {t.cancel}</Button>
          </div>
        )}
      </div>

      <p role="status" aria-live="polite" data-testid="ssh-status" className="text-sm">{status}</p>

      {error && (
        <Alert variant="error">
          <p>{error}</p>
          {stderr && (
            <>
              <p className="mt-2 text-xs font-bold">{t.sshkeygenOutput}</p>
              <pre data-testid="ssh-stderr" className="mt-1 overflow-auto whitespace-pre-wrap break-words text-xs">{stderr}</pre>
            </>
          )}
        </Alert>
      )}
    </div>
  );
}
