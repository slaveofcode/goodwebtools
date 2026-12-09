import { useRun } from './RunPanel';

const fmtSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function InspectTab() {
  const { t, container } = useRun();
  const c = container?.config;
  const none = <span className="text-muted-foreground">{t.none}</span>;
  const list = (xs: string[] | null | undefined) => (xs?.length ? <code className="break-all font-mono text-xs">{xs.join(' ')}</code> : none);
  const labels = Object.entries(c?.labels ?? {});
  return (
    <div className="space-y-3" data-testid="dfr-inspect">
      {c && (
        <dl className="grid gap-1 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-3">
          <dt className="font-bold">{t.inspectEntrypoint}</dt><dd>{list(c.entrypoint)}</dd>
          <dt className="font-bold">{t.inspectCmd}</dt><dd>{list(c.cmd)}</dd>
          <dt className="font-bold">{t.inspectWorkdir}</dt><dd>{c.workingDir ? <code className="font-mono text-xs">{c.workingDir}</code> : none}</dd>
          <dt className="font-bold">{t.inspectUser}</dt><dd>{c.user ? <code className="font-mono text-xs">{c.user}</code> : none}</dd>
          <dt className="font-bold">{t.inspectPorts}</dt><dd>{c.exposedPorts.length ? <code className="font-mono text-xs">{c.exposedPorts.join(', ')}</code> : none}</dd>
          <dt className="font-bold">{t.inspectEnv}</dt>
          <dd>{c.env.length ? <ul className="space-y-0.5">{c.env.map(e => <li key={e}><code className="break-all font-mono text-xs">{e}</code></li>)}</ul> : none}</dd>
          <dt className="font-bold">{t.inspectLabels}</dt>
          <dd>{labels.length ? <ul className="space-y-0.5">{labels.map(([k, v]) => <li key={k}><code className="break-all font-mono text-xs">{k}={v}</code></li>)}</ul> : none}</dd>
          <dt className="font-bold">{t.inspectLayers}</dt><dd>{c.layers}</dd>
          <dt className="font-bold">{t.inspectSize}</dt><dd>{c.size ? fmtSize(c.size) : none}</dd>
        </dl>
      )}
      <details>
        <summary className="cursor-pointer text-sm font-bold">{t.raw}</summary>
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all border-2 border-border bg-surface p-2 font-mono text-xs">{container?.raw}</pre>
      </details>
    </div>
  );
}
