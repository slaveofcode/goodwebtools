import { useEffect, useRef, useState } from 'react';
import { Download, Plus, Send, Square, Play, Trash2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { downloadService } from '@/services/download.service';
import type { ShellSession } from '@/services/unkernel/engine';
import {
  MAX_PREVIEW, MAX_REQUEST_BODY, MAX_TIMEOUT_S, METHODS, REQUEST_TIMEOUT_S, SERVE_LINE,
  defaultPort, parseResponse, ptyExitCode, requestArgv, validatePath, validatePort, type HttpResponse, type Method,
} from '@/tools/dev/dockerrun.lib';
import { useRun } from './RunPanel';
import { appendLog } from './log';

const field = 'block w-full border-2 border-border bg-background px-2 py-1.5 text-sm font-normal';
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b[()][A-Za-z0-9]/g;
const HISTORY = 20;

interface Req {
  method: Method; port: string; path: string; headers: { name: string; value: string }[];
  body: string; file: { name: string; bytes: Uint8Array } | null; json: boolean; timeout: string;
}
interface Done { req: Req; status: number; timeMs: number }

const fmtSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);

/** Body text to show: pretty JSON, UTF-8 text (cut at MAX_PREVIEW), or null for binary. */
function bodyText(res: HttpResponse): string | null {
  const type = res.headers.find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? '';
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(res.body); } catch { return null; }
  if (/json/i.test(type)) {
    try { return JSON.stringify(JSON.parse(text), null, 2); } catch { /* shown as text */ }
  }
  return text.length > MAX_PREVIEW ? text.slice(0, MAX_PREVIEW) : text;
}

export function ServerTab() {
  const { t, container, busy, runQueued, getEngine, registerSession, showError, failText } = useRun();
  const [serving, setServing] = useState(false);
  const [log, setLog] = useState('');
  const session = useRef<{ shell: ShellSession; close: () => Promise<void> } | null>(null);
  const logEl = useRef<HTMLPreElement | null>(null);
  const [req, setReq] = useState<Req>(() => ({
    method: 'GET', port: String(defaultPort(container?.config ?? null)), path: '/', headers: [],
    body: '', file: null, json: false, timeout: String(REQUEST_TIMEOUT_S),
  }));
  const [res, setRes] = useState<HttpResponse | null>(null);
  const [history, setHistory] = useState<Done[]>([]);

  useEffect(() => () => { void session.current?.close(); }, []);
  useEffect(() => { const el = logEl.current; if (el) el.scrollTop = el.scrollHeight; }, [log]);

  const startServer = async () => {
    if (session.current) return;
    try {
      const engine = await getEngine();
      const shell = engine.spawnShell({ cols: 200, rows: 50 });
      const state = { lines: [] as string[], partial: '' };
      const dec = new TextDecoder();
      let unregister = () => {};
      const close = async () => {
        unregister();
        if (session.current?.shell === shell) session.current = null;
        setServing(false);
        await shell.close().catch(() => {});
      };
      unregister = registerSession(close);
      session.current = { shell, close };
      setServing(true);
      setLog('');
      await shell.write(SERVE_LINE);
      void (async () => {
        const reader = shell.output.getReader();
        let head = '';
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            const text = dec.decode(value, { stream: true });
            if (head.length < 4096) head += text;
            setLog(appendLog(state, text.replace(ANSI, '')));
          }
        } catch { /* the pty went away */ }
        // run.sh could not start the server (no default command, no container): say why.
        const code = ptyExitCode(head);
        const failed = code === null ? null : failText(head.replace(/\r/g, ''), code);
        if (failed) showError(failed);
        await close();
      })();
    } catch (e) {
      showError(`${t.engine} (${(e as Error)?.message || String(e)})`);
    }
  };

  const send = async (r: Req) => {
    const port = validatePort(r.port);
    if (port === null) { showError(t.badPort); return; }
    if (!validatePath(r.path)) { showError(t.badPath); return; }
    const timeout = validatePort(r.timeout);
    if (timeout === null || timeout > MAX_TIMEOUT_S) { showError(t.badTimeout); return; }
    const headers: [string, string][] = [];
    for (const h of r.headers) {
      if (!h.name.trim() && !h.value.trim()) continue;
      if (!HEADER_NAME.test(h.name.trim()) || /[\r\n]/.test(h.value)) { showError(t.badHeaders); return; }
      headers.push([h.name.trim(), h.value.trim()]);
    }
    if (r.json && !headers.some(([k]) => k.toLowerCase() === 'content-type')) headers.unshift(['Content-Type', 'application/json']);
    const body = r.file ? r.file.bytes : r.body ? new TextEncoder().encode(r.body) : null;
    if (body && body.length > MAX_REQUEST_BODY) { showError(t.bodyTooBig); return; }
    setRes(null);
    const out = await runQueued((engine, signal) => engine.run('sh', requestArgv({
      method: r.method, port, path: r.path, outDir: 'out', headers, dataFile: body ? 'req.body' : undefined, timeoutS: timeout,
    }), { files: body ? { 'req.body': body } : {}, outputDir: 'out', signal }));
    if (!out) return;
    if (out.exitCode !== 0) { showError(failText(out.stderr, out.exitCode) ?? t.requestFailed(out.exitCode)); return; }
    const parsed = parseResponse(out.stdout, out.files.headers ?? new Uint8Array(), out.files.body ?? new Uint8Array());
    if ('error' in parsed) {
      showError(parsed.error === 'refused' ? t.refused(port) : parsed.error === 'timeout' ? t.timeout(timeout) : t.requestFailed(parsed.curl));
      return;
    }
    setRes(parsed);
    setHistory(h => [{ req: r, status: parsed.status, timeMs: parsed.timeMs }, ...h].slice(0, HISTORY));
  };

  const set = (patch: Partial<Req>) => setReq(r => ({ ...r, ...patch }));
  const setHeader = (i: number, patch: Partial<Req['headers'][number]>) =>
    setReq(r => ({ ...r, headers: r.headers.map((h, j) => (j === i ? { ...h, ...patch } : h)) }));

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_REQUEST_BODY) { showError(t.bodyTooBig); return; }
    set({ file: { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } });
  };

  const text = res ? bodyText(res) : null;
  const saveBody = async () => {
    if (!res) return;
    try { await downloadService.download(new Blob([res.body as BlobPart], { type: 'application/octet-stream' }), 'response-body'); }
    catch (e) { if ((e as Error)?.name !== 'AbortError') showError((e as Error).message || String(e)); }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          {!serving
            ? <Button onClick={startServer} data-testid="dfr-serve-start"><Play className="h-4 w-4" aria-hidden="true" /> {t.startServer}</Button>
            : <Button variant="secondary" onClick={() => session.current?.close()} data-testid="dfr-serve-stop"><Square className="h-4 w-4" aria-hidden="true" /> {t.stopServer}</Button>}
        </div>
        {(serving || log) && (
          <div className="space-y-1">
            <p className="text-sm font-bold">{t.serverLog}</p>
            <pre ref={logEl} data-testid="dfr-serve-log" className="max-h-60 overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-surface p-2 font-mono text-xs">{log}</pre>
          </div>
        )}
      </div>

      <form className="space-y-3 border-2 border-border p-3" onSubmit={e => { e.preventDefault(); if (!busy) void send(req); }}>
        <p className="text-xs text-muted-foreground">{t.onlyLocal}</p>
        <div className="grid gap-2 sm:grid-cols-[auto_6rem_1fr]">
          <label className="block space-y-1 text-sm font-bold">
            <span className="block">{t.method}</span>
            <select value={req.method} onChange={e => set({ method: e.target.value as Method })} data-testid="dfr-req-method" className={field}>
              {METHODS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <label className="block space-y-1 text-sm font-bold">
            <span className="block">{t.port}</span>
            <input value={req.port} onChange={e => set({ port: e.target.value })} inputMode="numeric" autoComplete="off" data-testid="dfr-req-port" className={`${field} font-mono`} />
          </label>
          <label className="block space-y-1 text-sm font-bold">
            <span className="block">{t.path}</span>
            <input value={req.path} onChange={e => set({ path: e.target.value })} autoComplete="off" spellCheck={false} data-testid="dfr-req-path" className={`${field} font-mono`} />
          </label>
        </div>
        <div className="space-y-1">
          <p className="text-sm font-bold">{t.headers}</p>
          {req.headers.map((h, i) => (
            <div key={i} className="flex gap-2">
              <input value={h.name} onChange={e => setHeader(i, { name: e.target.value })} placeholder="Name" aria-label={`${t.headers} ${i + 1}`} autoComplete="off" spellCheck={false} data-testid="dfr-req-header-name" className={`${field} font-mono`} />
              <input value={h.value} onChange={e => setHeader(i, { value: e.target.value })} placeholder="value" aria-label={`${t.headers} ${i + 1}`} autoComplete="off" spellCheck={false} data-testid="dfr-req-header-value" className={`${field} font-mono`} />
              <Button type="button" variant="ghost" onClick={() => set({ headers: req.headers.filter((_, j) => j !== i) })} aria-label={t.removeHeader} className="px-2"><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
            </div>
          ))}
          <Button type="button" variant="ghost" onClick={() => set({ headers: [...req.headers, { name: '', value: '' }] })} className="px-2 py-1 text-xs" data-testid="dfr-req-header-add"><Plus className="h-3 w-3" aria-hidden="true" /> {t.headers}</Button>
        </div>
        <label className="block space-y-1 text-sm font-bold">
          <span className="block">{t.body}</span>
          <textarea value={req.body} onChange={e => set({ body: e.target.value, file: null })} rows={3} spellCheck={false} disabled={!!req.file} data-testid="dfr-req-body" className={`${field} font-mono`} />
        </label>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="cursor-pointer border-2 border-border px-3 py-1.5 text-xs font-bold uppercase">
            {req.file ? req.file.name : t.bodyFile}
            <input type="file" className="hidden" data-testid="dfr-req-file" onChange={e => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {req.file && <Button type="button" variant="ghost" onClick={() => set({ file: null })} className="px-2 py-1 text-xs">✕</Button>}
          <label className="flex items-center gap-2 font-bold">
            <input type="checkbox" checked={req.json} onChange={e => set({ json: e.target.checked })} data-testid="dfr-req-json" className="h-4 w-4" /> JSON
          </label>
          <label className="flex items-center gap-2 font-bold">
            {t.timeoutLabel}
            <input value={req.timeout} onChange={e => set({ timeout: e.target.value })} inputMode="numeric" data-testid="dfr-req-timeout" className={`${field} w-16 font-mono`} />
          </label>
          <Button type="submit" disabled={busy} data-testid="dfr-req-send" className="ml-auto"><Send className="h-4 w-4" aria-hidden="true" /> {t.send}</Button>
        </div>
      </form>

      {res && (
        <div className="space-y-2">
          <p data-testid="dfr-res-status" className="text-sm">
            <span className="font-bold">{t.status}</span> <span className="font-mono">{res.status} {res.statusText}</span>
            <span className="ml-3 text-muted-foreground">{t.time} {res.timeMs} ms · {fmtSize(res.body.length)}</span>
          </p>
          {res.truncated && <p className="text-xs text-muted-foreground">{t.truncated}</p>}
          <table data-testid="dfr-res-headers" className="w-full border-2 border-border text-xs">
            <tbody>
              {res.headers.map(([k, v], i) => (
                <tr key={i} className="border-b border-border align-top">
                  <th scope="row" className="whitespace-nowrap px-2 py-0.5 text-left font-mono font-bold">{k}</th>
                  <td className="break-all px-2 py-0.5 font-mono">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {text !== null
            ? <pre data-testid="dfr-res-body" className="max-h-80 overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-surface p-2 font-mono text-xs">{text}</pre>
            : <p data-testid="dfr-res-body" className="text-sm text-muted-foreground">{t.binary}</p>}
          {(text === null || res.body.length > MAX_PREVIEW) && (
            <Button variant="secondary" onClick={saveBody}><Download className="h-4 w-4" aria-hidden="true" /> {t.download}</Button>
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="space-y-1">
          <p className="text-sm font-bold">{t.history}</p>
          <ul className="divide-y-2 divide-border border-2 border-border text-xs">
            {history.map((h, i) => (
              <li key={i} data-testid="dfr-history-row" className="flex flex-wrap items-center gap-2 px-2 py-1 font-mono">
                <span className="font-bold">{h.req.method}</span>
                <span className="break-all">:{h.req.port}{h.req.path}</span>
                <span>{h.status}</span>
                <span className="text-muted-foreground">{h.timeMs} ms</span>
                <Button variant="ghost" onClick={() => { setReq(h.req); void send(h.req); }} disabled={busy} className="ml-auto px-2 py-0.5 text-xs" data-testid="dfr-resend">
                  <RotateCcw className="h-3 w-3" aria-hidden="true" /> {t.resend}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
