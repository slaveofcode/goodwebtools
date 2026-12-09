import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { Terminal } from '@xterm/xterm';
import type { FitAddon } from '@xterm/addon-fit';
import { Button } from '@/components/ui/Button';
import type { ShellSession } from '@/services/unkernel/engine';
import { SHELL_LINE, ptyExitCode, runErrorKind } from '@/tools/dev/dockerrun.lib';
import { useRun } from './RunPanel';

/**
 * A shell inside the container: a pty on the engine whose shell is replaced by the run
 * driver's (SHELL_LINE). Stays mounted while another tab shows, so the session lives on.
 */
export function TerminalTab() {
  const { t, getEngine, registerSession, showError, failText } = useRun();
  const host = useRef<HTMLDivElement>(null);
  const term = useRef<{ term: Terminal; fit: FitAddon; ro: ResizeObserver } | null>(null);
  const session = useRef<{ shell: ShellSession; close: () => Promise<void> } | null>(null);
  const gen = useRef(0);
  const [ended, setEnded] = useState(false);
  const [noShell, setNoShell] = useState(false);

  const close = async () => {
    gen.current++;
    const s = session.current;
    session.current = null;
    if (s) await s.close();
  };

  const open = async () => {
    const id = ++gen.current;
    setEnded(false);
    try {
      if (!term.current) {
        const [{ Terminal: Xterm }, { FitAddon: Fit }] = await Promise.all([
          import('@xterm/xterm'), import('@xterm/addon-fit'), import('@xterm/xterm/css/xterm.css'),
        ]);
        const el = host.current;
        if (id !== gen.current || !el) return;
        const xt = new Xterm({
          cursorBlink: true, fontSize: 14,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          theme: { background: '#000000', foreground: '#e5e5e5' },
        });
        const fit = new Fit();
        xt.loadAddon(fit);
        xt.open(el);
        xt.textarea?.setAttribute('aria-label', t.tabTerminal);
        try { fit.fit(); } catch { /* hidden */ }
        const ro = new ResizeObserver(() => { try { fit.fit(); } catch { /* hidden */ } });
        ro.observe(el);
        term.current = { term: xt, fit, ro };
      }
      const xt = term.current.term;
      const engine = await getEngine();
      if (id !== gen.current) return;
      const shell = engine.spawnShell({ cols: xt.cols, rows: xt.rows });
      const subs = [
        xt.onData(d => { void shell.write(d).catch(() => {}); }),
        xt.onResize(({ cols, rows }) => shell.resize(cols, rows)),
      ];
      let unregister = () => {};
      const closeShell = async () => {
        unregister();
        subs.forEach(s => s.dispose());
        await shell.close().catch(() => {});
      };
      unregister = registerSession(closeShell);
      session.current = { shell, close: closeShell };
      await shell.write(SHELL_LINE);
      void (async () => {
        const reader = shell.output.getReader();
        // The start of the session, where run.sh prints its error line when it cannot open a shell.
        const dec = new TextDecoder();
        let head = '';
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            xt.write(value);
            if (head.length < 4096) head += dec.decode(value, { stream: true });
          }
        } catch { /* the pty went away */ }
        if (session.current?.shell === shell) { session.current = null; await closeShell(); }
        if (id !== gen.current) return;
        const code = ptyExitCode(head);
        const out = head.replace(/\r/g, '');
        if (code !== null) {
          const failed = failText(out, code);
          if (failed) showError(failed);
          if (runErrorKind(out, code) === 'no-shell') { setNoShell(true); return; }
        }
        setEnded(true);
      })();
      xt.focus();
    } catch (e) {
      if (id === gen.current) showError(`${t.engine} (${(e as Error)?.message || String(e)})`);
    }
  };

  useEffect(() => {
    void open();
    return () => {
      void close();
      const tm = term.current;
      term.current = null;
      if (tm) { tm.ro.disconnect(); tm.term.dispose(); }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{t.terminalHint}</p>
      <div ref={host} data-testid="dfr-term" className="h-80 w-full overflow-hidden border-2 border-border bg-black p-1" />
      {ended && !noShell && (
        <Button variant="secondary" onClick={() => { term.current?.term.reset(); void open(); }} data-testid="dfr-term-restart">
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> {t.restartTerminal}
        </Button>
      )}
    </div>
  );
}
