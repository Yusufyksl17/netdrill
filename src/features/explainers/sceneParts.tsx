import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/** Shared pieces of the explainer pictures: our own glyphs (no Cisco icons, spec §7.6). */

export interface Point {
  x: number;
  y: number;
}

/** One packet cycle; each leg takes a fifth of it (see `nd-packet` in globals.css). */
export const CYCLE = 3.6;

/** One leg of a packet as a dot moving from `a` to `b`. */
export function Dot({ a, b, delay, late }: { a: Point; b: Point; delay: number; late: boolean }) {
  const style = {
    '--x0': `${a.x}px`,
    '--y0': `${a.y}px`,
    '--x1': `${b.x}px`,
    '--y1': `${b.y}px`,
    animation: `nd-packet ${CYCLE}s linear ${delay}s infinite both`,
  } as CSSProperties;
  return (
    <circle
      r={6}
      style={style}
      strokeWidth={2}
      className={cn('stroke-surface opacity-0', late ? 'fill-warning' : 'fill-accent')}
    />
  );
}

/** A router: circle with two arrows. */
export function RouterGlyph({ at, r = 22, dim }: { at: Point; r?: number; dim?: boolean }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      <circle
        r={r}
        strokeWidth={2.5}
        className={cn('fill-surface', dim ? 'stroke-muted' : 'stroke-accent')}
      />
      <g className="fill-none stroke-text" strokeWidth={2.2} strokeLinecap="round">
        <path d="M-10 -4 L10 -4 M5 -9 L10 -4 L5 1" />
        <path d="M10 4 L-10 4 M-5 -1 L-10 4 L-5 9" />
      </g>
    </g>
  );
}

/** A switch: rounded box with two arrows. */
export function SwitchGlyph({ at, accent = false }: { at: Point; accent?: boolean }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      <rect
        x={-28}
        y={-17}
        width={56}
        height={34}
        rx={7}
        strokeWidth={2.5}
        className={cn(accent ? 'fill-accent/15 stroke-accent' : 'fill-surface stroke-accent')}
      />
      <g className="fill-none stroke-text" strokeWidth={2.2} strokeLinecap="round">
        <path d="M-13 -4 L11 -4 M7 -8 L11 -4 L7 0" />
        <path d="M13 4 L-11 4 M-7 0 L-11 4 L-7 8" />
      </g>
    </g>
  );
}

/** The pulsing ring around the device a step is about. */
export function FocusRing({ at, r }: { at: Point; r: number }) {
  return (
    <circle
      cx={at.x}
      cy={at.y}
      r={r}
      strokeWidth={2.5}
      className="fill-none stroke-warning motion-safe:animate-[nd-pulse_1.6s_ease-in-out_infinite]"
    />
  );
}
