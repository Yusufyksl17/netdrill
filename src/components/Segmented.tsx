import { cn } from '@/lib/utils';

interface SegmentedProps<T extends string | number> {
  label: string;
  options: readonly { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (value: T) => void;
}

/** A small row of mutually exclusive choices (one setting, one row). */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex h-9 min-w-11 items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors [&_svg]:size-4',
            value === o.value
              ? 'border-accent bg-accent/15 text-accent'
              : 'bg-surface text-muted hover:text-text',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
