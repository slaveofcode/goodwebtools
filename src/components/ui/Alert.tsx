import { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { announce } from '@/services/agent/agent-status';

interface AlertProps {
  variant: 'error' | 'success';
  children: React.ReactNode;
}

export function Alert({ variant, children }: AlertProps) {
  const isError = variant === 'error';
  const ref = useRef<HTMLDivElement>(null);
  const said = useRef('');
  // Tell agents driving the page that something went wrong (and what) — once per message.
  useEffect(() => {
    const text = ref.current?.textContent?.trim() ?? '';
    if (isError && text && text !== said.current) { said.current = text; announce('error', text); }
  });
  return (
    <div
      ref={ref}
      role={isError ? 'alert' : undefined}
      className={`flex items-start gap-2 border-2 border-border p-3 text-sm font-medium shadow-brutal-sm ${
        isError
          ? 'bg-red-400 text-black'
          : 'bg-green-400 text-black'
      }`}
    >
      {isError ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <div className="break-words">{children}</div>
    </div>
  );
}
