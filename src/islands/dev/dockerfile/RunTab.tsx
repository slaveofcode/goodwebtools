import { useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { RUN_MAX_OUTPUT, execArgv, outputMatcher, splitCommand, testVerdict, validatePath } from '@/tools/dev/dockerrun.lib';
import { useRun } from './RunPanel';
import { appendLog } from './log';

const field = 'block w-full border-2 border-border bg-background px-2 py-1.5 text-sm font-normal';
const ENV_RE = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/;

export function RunTab() {
  const { t, container, busy, runQueued, showError, failText } = useRun();
  const [cmd, setCmd] = useState('');
  const [env, setEnv] = useState('');
  const [workdir, setWorkdir] = useState('');
  const [test, setTest] = useState(false);
  const [expect, setExpect] = useState('');
  const [log, setLog] = useState('');
  const [exit, setExit] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<'pass' | 'fail' | null>(null);
  const [cut, setCut] = useState(false);
  const logEl = useRef<HTMLPreElement | null>(null);

  const cfg = container?.config;
  const def = [...(cfg?.entrypoint ?? []), ...(cfg?.cmd ?? [])].join(' ');

  const run = async (custom: boolean) => {
    let words: string[] | undefined;
    if (custom) {
      const w = splitCommand(cmd);
      if (w === null) { showError(t.badCommand); return; }
      words = w.length ? w : undefined;
    }
    const pairs: [string, string][] = [];
    for (const line of env.split('\n')) {
      if (!line.trim()) continue;
      const m = ENV_RE.exec(line.trim());
      if (!m) { showError(t.badEnv); return; }
      pairs.push([m[1], m[2]]);
    }
    if (workdir.trim() && !validatePath(workdir.trim())) { showError(t.badPath); return; }
    setLog(''); setExit(null); setVerdict(null); setCut(false);
    const state = { lines: [] as string[], partial: '' };
    // Only the last lines and a match for the expected text are kept, not the whole output.
    const match = outputMatcher(test ? expect || undefined : undefined);
    let streamed = false;
    const res = await runQueued((engine, signal) => engine.run('sh', execArgv({ cmd: words, workdir: workdir.trim() || undefined, env: pairs }), {
      signal,
      maxOutput: RUN_MAX_OUTPUT,
      onOutput: chunk => {
        streamed = true;
        match.feed(chunk);
        setLog(appendLog(state, chunk));
        const el = logEl.current;
        if (el) requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
      },
    }));
    if (!res) return;
    const failed = failText(res.stderr, res.exitCode);
    if (failed) { showError(failed); return; }
    if (!streamed) { const text = res.stdout + res.stderr; match.feed(text); setLog(appendLog(state, text)); }
    if (res.truncated) { setCut(true); if (test) setVerdict('fail'); return; }
    setExit(res.exitCode);
    if (test) setVerdict(testVerdict(res.exitCode, match.found()));
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">{t.defaultIs(def || t.none)}</p>
        <Button onClick={() => run(false)} disabled={busy} data-testid="dfr-run-default"><Play className="h-4 w-4" aria-hidden="true" /> {t.runDefault}</Button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block min-w-0 flex-1 space-y-1 text-sm font-bold">
          <span className="block">{t.runCommand}</span>
          <input value={cmd} onChange={e => setCmd(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !busy) void run(true); }}
            placeholder={t.commandPlaceholder} autoComplete="off" spellCheck={false} data-testid="dfr-cmd" className={`${field} font-mono`} />
        </label>
        <Button variant="secondary" onClick={() => run(true)} disabled={busy} data-testid="dfr-run-cmd">{t.runCommand}</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-sm font-bold">
          <span className="block">{t.env}</span>
          <textarea value={env} onChange={e => setEnv(e.target.value)} rows={2} spellCheck={false} placeholder="KEY=value" data-testid="dfr-env" className={`${field} font-mono`} />
          <span className="block text-xs font-normal text-muted-foreground">{t.envHelp}</span>
        </label>
        <label className="block space-y-1 text-sm font-bold">
          <span className="block">{t.workdir}</span>
          <input value={workdir} onChange={e => setWorkdir(e.target.value)} placeholder={cfg?.workingDir || '/'} autoComplete="off" spellCheck={false} data-testid="dfr-workdir" className={`${field} font-mono`} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2 font-bold">
          <input type="checkbox" checked={test} onChange={e => setTest(e.target.checked)} data-testid="dfr-test" className="h-4 w-4" />
          {t.testMode}
        </label>
        {test && (
          <input value={expect} onChange={e => setExpect(e.target.value)} placeholder={t.expectContains} aria-label={t.expectContains}
            autoComplete="off" spellCheck={false} data-testid="dfr-expect" className={`${field} max-w-xs`} />
        )}
      </div>
      {(log || exit !== null) && (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-bold">{t.output}</span>
            {exit !== null && <span data-testid="dfr-exit" className="font-mono text-xs">{t.exitCode(exit)}</span>}
            {verdict && (
              <span data-testid="dfr-verdict" className={`border-2 border-border px-2 py-0.5 text-xs font-bold uppercase ${verdict === 'pass' ? 'bg-accent text-accent-foreground' : 'bg-red-500 text-white'}`}>
                {verdict === 'pass' ? t.pass : t.fail}
              </span>
            )}
          </div>
          {cut && <p data-testid="dfr-run-cut" role="status" className="text-xs text-muted-foreground">{t.outputCut}</p>}
          <pre ref={logEl} data-testid="dfr-run-log" className="max-h-80 overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-surface p-2 font-mono text-xs">{log}</pre>
        </div>
      )}
    </div>
  );
}
