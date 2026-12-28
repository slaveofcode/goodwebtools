/** Small pieces shared by the board and card games. */
import { useEffect, useState, type ReactNode } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useExpand } from '@/hooks/useExpand';

export const gameButton = 'inline-flex min-h-10 items-center justify-center gap-1.5 border-2 border-border bg-muted px-3 text-sm font-bold text-foreground hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-accent aria-pressed:text-accent-foreground';

export const Stat = ({ label, value, testId }: { label: string; value: ReactNode; testId?: string }) => (
  <div className="min-w-0 flex-1 border-2 border-border px-2 py-1 text-center text-sm"><span className="text-muted-foreground">{label}</span> <span className="font-black tabular-nums" data-testid={testId}>{value}</span></div>
);

/** The playing area with a full-screen button. `children` gets the expanded state. */
export function Stage({ stats, labels, children }: { stats: ReactNode; labels: { expand: string; exit: string }; children: (expanded: boolean) => ReactNode }) {
  const { ref, expanded, enter, exit } = useExpand<HTMLDivElement>();
  return (
    <div ref={ref} className={expanded ? 'fixed inset-0 z-[60] flex flex-col items-center gap-3 overflow-auto bg-background p-3' : 'flex flex-col items-center gap-3'}>
      <div className="flex w-full max-w-2xl items-stretch gap-2">
        {stats}
        <button type="button" onClick={e => { e.currentTarget.blur(); if (expanded) exit(); else enter(); }} aria-label={expanded ? labels.exit : labels.expand} className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-border">
          {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </div>
      {children(expanded)}
    </div>
  );
}

/** Seconds played: counts while `running` and the page is visible. */
export function useSeconds(running: boolean) {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => { if (!document.hidden) setS(x => x + 1); }, 1000);
    return () => clearInterval(id);
  }, [running]);
  return [s, setS] as const;
}
export const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
export const GAME_LABELS = { en: { expand: 'Full screen', exit: 'Leave full screen' }, id: { expand: 'Layar penuh', exit: 'Keluar layar penuh' } };
