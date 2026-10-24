import { useRef, type ReactNode } from 'react';
import { useOverflows } from '@/lib/useOverflows';
import { cn } from '@/lib/utils';

/** Dark terminal box (stays dark in both themes, spec §7.5). */
export function TerminalBox({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const overflows = useOverflows(ref);
  return (
    <div
      ref={ref}
      tabIndex={overflows ? 0 : undefined}
      className={cn(
        'overflow-x-auto rounded-xl bg-term-bg p-4 font-mono text-sm leading-7 text-[#e6edf3] sm:text-[15px]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PromptLine({ prompt, children }: { prompt: string; children?: ReactNode }) {
  return (
    <div className="min-h-7 break-words whitespace-pre-wrap">
      {prompt && <span className="text-term-prompt select-none">{prompt} </span>}
      {children}
    </div>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className="h-3 flex-1 overflow-hidden rounded-full bg-border"
    >
      <div
        className="h-full rounded-full bg-accent transition-[width] duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Circular progress ring with the percentage in the middle. */
export function Ring({
  value,
  size = 56,
  label,
  text,
  className,
}: {
  value: number | undefined;
  size?: number;
  label: string;
  /** Shown in the middle instead of the percentage. */
  text?: string;
  className?: string;
}) {
  const r = 15.5;
  const c = 2 * Math.PI * r;
  const pct = value === undefined ? 0 : Math.round(value * 100);
  return (
    <div
      className={cn('relative shrink-0', className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={
        value === undefined ? `${label}: no answers yet` : `${label}: ${text ?? `${pct}%`}`
      }
    >
      <svg viewBox="0 0 36 36" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3.5" className="stroke-border" />
        {pct > 0 && (
          <circle
            cx="18"
            cy="18"
            r={r}
            fill="none"
            strokeWidth="3.5"
            strokeLinecap="round"
            className="stroke-accent transition-[stroke-dasharray] duration-500"
            strokeDasharray={`${(pct / 100) * c} ${c}`}
          />
        )}
      </svg>
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center text-xs font-semibold"
      >
        {text ?? (value === undefined ? '–' : `${pct}%`)}
      </span>
    </div>
  );
}
