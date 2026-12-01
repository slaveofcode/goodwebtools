import { useEffect, useRef } from 'react';
import { announce } from '@/services/agent/agent-status';

export interface ProgressBarProps {
  percent: number;
  label?: string;
}

export function ProgressBar({ percent, label }: ProgressBarProps) {
  const clampedPercent = Math.min(Math.max(percent, 0), 100);
  // Let agents driving the page know work is in progress (every 10%).
  const step = useRef(-1);
  useEffect(() => {
    const s = Math.floor(clampedPercent / 10);
    if (s !== step.current) { step.current = s; announce('working', `${label ? `${label} ` : ''}${clampedPercent.toFixed(0)}%`); }
  }, [clampedPercent, label]);

  return (
    <div className="w-full">
      {label && (
        <div className="mb-2 flex justify-between text-sm font-bold uppercase tracking-wide">
          <span>{label}</span>
          <span>{clampedPercent.toFixed(0)}%</span>
        </div>
      )}
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clampedPercent)} aria-label={label} className="h-4 w-full overflow-hidden border-2 border-border bg-muted">
        <div className="h-full bg-accent transition-all" style={{ width: `${clampedPercent}%` }} />
      </div>
    </div>
  );
}
