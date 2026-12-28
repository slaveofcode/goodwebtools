import { Component, lazy, startTransition, Suspense, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { getToolById } from '@/registry/tools';
import type { Lang } from '@/i18n/config';
import ReportButton from '@/islands/report/ReportButton';
import ReportDialog from '@/islands/report/ReportDialog';
import { installGlobalCapture } from '@/services/report/breadcrumbs';
import { openReportDialog } from '@/services/report/reporter';
import { runHandoff } from '@/services/companion-handoff';
import { runUrlPrefill } from '@/services/agent/url-prefill';
import { ensureStatusElement } from '@/services/agent/agent-status';
import { registerPageTools } from '@/services/agent/webmcp';
import { clearPageFiles } from '@/services/agent/page-files';
import { reloadForIsolation } from '@/services/isolation-reload';
import { runDropHandoff } from '@/services/drop-handoff';
import ExtensionPromo from '@/islands/ExtensionPromo';

interface ToolHostProps {
  toolId: string;
  /** Current locale — forwarded to tools that localize their own UI. */
  lang?: Lang;
}

interface BoundaryProps {
  children: ReactNode;
}

interface BoundaryState {
  error: Error | null;
}

/** Catches render/hydration errors in a tool so it never silently blanks out. */
class ToolErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Tool crashed:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="space-y-2 border-2 border-border bg-red-400 p-4 text-black shadow-brutal-sm">
          <p className="font-bold uppercase">This tool hit an error</p>
          <pre className="overflow-auto whitespace-pre-wrap break-words text-sm">
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={() => openReportDialog({ error: this.state.error })}
            className="border-2 border-border bg-white px-3 py-1 text-sm font-bold text-black"
          >
            Report this crash
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * For tools whose first screen depends on the visit (`perVisit` in the registry). React would find
 * that the server's HTML doesn't match and throw it away with errors. Instead, leave that HTML
 * alone while the page starts, then swap in the visitor's own version in one go.
 */
function PerVisit({ children }: { children: ReactNode }) {
  const [started, setStarted] = useState(false);
  // As a transition, the server's version stays on screen until the tool's code has loaded.
  useEffect(() => startTransition(() => setStarted(true)), []);
  if (typeof window === 'undefined') return <div>{children}</div>;
  return started ? <div key="visit">{children}</div> : <div key="server" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: '' }} />;
}

/**
 * Client-side dynamic loader for a tool island. Looks the tool up in the
 * registry and lazily imports its component via the registry `load()` fn, so
 * one route file serves every tool without hardcoding imports.
 */
export default function ToolHost({ toolId, lang }: ToolHostProps) {
  const tool = getToolById(toolId);

  useEffect(() => { installGlobalCapture(); }, []);
  // Data handed over by the Companion extension (right-click menu / launcher).
  useEffect(() => { void runHandoff(); }, []);
  // Agents: fill-in links (?text=…) and a status signal they can read.
  useEffect(() => { ensureStatusElement(); void runUrlPrefill(); }, []);
  // WebMCP: this tool's actions for browser AI agents (no-op where unsupported).
  useEffect(() => {
    const off = registerPageTools(toolId);
    return () => { off(); clearPageFiles(); };
  }, [toolId]);

  // Linux-engine tools need cross-origin isolation, which only a real navigation
  // delivers; after a client-router transition, reload once to pick up the headers.
  // A file dropped on the homepage (#gwt-drop) loads after any such reload, never before.
  useEffect(() => {
    const reloading = reloadForIsolation(tool?.needsIsolation);
    void runDropHandoff(reloading);
  }, [tool]);

  // `tool` is a stable registry reference derived from `toolId`, so keying on
  // both is equivalent to keying on `toolId` alone — and satisfies the linter.
  const LazyTool = useMemo(() => {
    if (!tool) return null;
    // Tools take no required props; a few read an optional `lang`.
    return lazy(tool.load) as unknown as ComponentType<{ lang?: Lang }>;
  }, [toolId, tool]);

  if (!tool || !LazyTool) {
    return <div className="py-12 text-center text-muted-foreground">Tool not found.</div>;
  }

  return (
    <>
      <ToolErrorBoundary>
        <Suspense
          fallback={<div className="py-12 text-center text-muted-foreground">Loading tool…</div>}
        >
          {tool.perVisit ? <PerVisit><LazyTool lang={lang} /></PerVisit> : <LazyTool lang={lang} />}
        </Suspense>
      </ToolErrorBoundary>
      <ExtensionPromo lang={lang} variant="tool" toolId={toolId} category={tool.category} />
      <div className="mt-6 flex justify-end">
        <ReportButton lang={lang} />
      </div>
      <ReportDialog lang={lang} toolId={toolId} />
    </>
  );
}
