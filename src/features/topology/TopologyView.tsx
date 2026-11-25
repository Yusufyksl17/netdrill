import { useId, useRef } from 'react';
import type { Topology } from '@/core/content';
import {
  describeDevice,
  describeLink,
  describeTopology,
  deviceLabel,
  shortInterface,
} from '@/core/diagnose/topology';
import { useOverflows } from '@/lib/useOverflows';
import { cn } from '@/lib/utils';
import { along, placeLabels, type Box, type LabelEnd, type Point } from './labels';

/**
 * Topology diagram (spec §7.6): our own SVG, scaled to the container. Positions come from the
 * JSON (0–100 grid). Trunks are thicker, an EtherChannel is two lines with an oval, a serial link
 * has a zigzag. Devices can be tapped when `onSelect` is given (investigate scenarios).
 */

type Device = Topology['devices'][number];
type Link = Topology['links'][number];

/** Pixels per grid unit and the margin around the devices. */
const SCALE = 4;
const PAD = 58;
const ICON = 22;

function layout(topo: Topology) {
  const xs = topo.devices.map((d) => d.x);
  const ys = topo.devices.map((d) => d.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = (Math.max(...xs) - minX) * SCALE + PAD * 2;
  const height = (Math.max(...ys) - minY) * SCALE + PAD * 2;
  const at = (x: number, y: number): Point => ({
    x: (x - minX) * SCALE + PAD,
    y: (y - minY) * SCALE + PAD,
  });
  return { width, height, at };
}

/** Simple original device glyphs (no Cisco icons, spec §7.6). */
function DeviceIcon({ type }: { type: Device['type'] }) {
  const glyph = 'stroke-current fill-none';
  switch (type) {
    case 'router':
      return (
        <g>
          <circle r={ICON} className="fill-surface stroke-accent" strokeWidth={2.5} />
          <g className={glyph} strokeWidth={2.2} strokeLinecap="round">
            <path d="M-10 -4 L10 -4 M5 -9 L10 -4 L5 1" />
            <path d="M10 4 L-10 4 M-5 -1 L-10 4 L-5 9" />
          </g>
        </g>
      );
    case 'l2switch':
    case 'l3switch':
      return (
        <g>
          <rect
            x={-ICON - 4}
            y={-ICON + 6}
            width={(ICON + 4) * 2}
            height={(ICON - 6) * 2}
            rx={7}
            className="fill-surface stroke-accent"
            strokeWidth={2.5}
          />
          <g className={glyph} strokeWidth={2.2} strokeLinecap="round">
            <path d="M-13 -4 L11 -4 M7 -8 L11 -4 L7 0" />
            <path d="M13 4 L-11 4 M-7 0 L-11 4 L-7 8" />
          </g>
          {type === 'l3switch' && (
            <text y={-ICON + 2} textAnchor="middle" className="fill-accent text-[10px] font-bold">
              L3
            </text>
          )}
        </g>
      );
    case 'pc':
      return (
        <g className="stroke-muted" strokeWidth={2.2}>
          <rect x={-16} y={-14} width={32} height={22} rx={3} className="fill-surface" />
          <path d="M-6 14 L6 14 M0 8 L0 14" className="fill-none" strokeLinecap="round" />
        </g>
      );
    case 'server':
      return (
        <g className="stroke-muted" strokeWidth={2.2}>
          <rect x={-12} y={-18} width={24} height={36} rx={3} className="fill-surface" />
          <path d="M-6 -9 L6 -9 M-6 -2 L6 -2" className="fill-none" strokeLinecap="round" />
        </g>
      );
    case 'cloud':
      return (
        <path
          d="M-16 10 C-26 10 -26 -4 -15 -4 C-14 -16 2 -18 6 -8 C16 -12 24 -2 18 6 C22 10 18 12 14 10 Z"
          className="fill-surface stroke-muted"
          strokeWidth={2.2}
        />
      );
  }
}

function LinkShape({ a, b, link }: { a: Point; b: Point; link: Link }) {
  const kind = link.kind ?? 'ethernet';
  const line = (p: Point, q: Point, width: number, key?: string) => (
    <line
      key={key}
      x1={p.x}
      y1={p.y}
      x2={q.x}
      y2={q.y}
      strokeWidth={width}
      className="stroke-muted"
      strokeLinecap="round"
    />
  );
  if (kind === 'etherchannel') {
    const mid = along(a, b, 0.5);
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    return (
      <g>
        {line(along(a, b, 0, -3.5), along(a, b, 1, -3.5), 2, 'l1')}
        {line(along(a, b, 0, 3.5), along(a, b, 1, 3.5), 2, 'l2')}
        <ellipse
          cx={mid.x}
          cy={mid.y}
          rx={7}
          ry={13}
          transform={`rotate(${angle} ${mid.x} ${mid.y})`}
          className="fill-none stroke-muted"
          strokeWidth={2}
        />
      </g>
    );
  }
  if (kind === 'serial') {
    // A zigzag in the middle of the line.
    const p1 = along(a, b, 0.44);
    const z1 = along(a, b, 0.48, 9);
    const z2 = along(a, b, 0.52, -9);
    const p2 = along(a, b, 0.56);
    return (
      <polyline
        points={[a, p1, z1, z2, p2, b].map((p) => `${p.x},${p.y}`).join(' ')}
        strokeWidth={2.5}
        strokeLinejoin="round"
        className="fill-none stroke-muted"
      />
    );
  }
  return line(a, b, kind === 'trunk' ? 5 : 2.5);
}

/** Small label with a halo so it stays readable over lines. */
function Label({ p, children, className }: { p: Point; children: string; className?: string }) {
  return (
    <text
      x={p.x}
      y={p.y}
      textAnchor="middle"
      dominantBaseline="middle"
      className={cn('fill-text stroke-bg text-[11px] [paint-order:stroke]', className)}
      strokeWidth={4}
      strokeLinejoin="round"
    >
      {children}
    </text>
  );
}

const ANNOTATION_TONE: Record<string, string> = {
  subnet: 'fill-[var(--color-domain-addressing)]',
  vlan: 'fill-[var(--color-domain-switching)]',
  area: 'fill-[var(--color-domain-ospf)]',
  note: 'fill-muted',
};

export interface TopologyViewProps {
  topology: Topology;
  /** Highlighted device (the open terminal). */
  selected?: string;
  /** Makes devices tappable. Only devices in `selectable` are, when given. */
  onSelect?: (deviceId: string) => void;
  selectable?: readonly string[];
  className?: string;
}

export function TopologyView({
  topology: topo,
  selected,
  onSelect,
  selectable,
  className,
}: TopologyViewProps) {
  const descId = useId();
  const { width, height, at } = layout(topo);
  const pos = new Map(topo.devices.map((d) => [d.id, at(d.x, d.y)]));
  const figureRef = useRef<HTMLElement>(null);
  const overflows = useOverflows(figureRef);
  // Interface labels: near each end of a link, moved out of each other's way (labels.ts).
  const ends: LabelEnd[] = [];
  for (const link of topo.links) {
    const a = pos.get(link.a[0]);
    const b = pos.get(link.b[0]);
    if (!a || !b) continue;
    ends.push({ from: a, to: b, text: shortInterface(link.a[1]), side: -11 });
    ends.push({ from: b, to: a, text: shortInterface(link.b[1]), side: 11 });
  }
  const obstacles: Box[] = topo.devices.flatMap((d) => {
    const p = pos.get(d.id)!;
    const name = deviceLabel(d);
    const w = name.length * 8 + 6;
    return [
      { x: p.x - ICON - 4, y: p.y - ICON - 4, w: (ICON + 4) * 2, h: (ICON + 4) * 2 },
      { x: p.x - w / 2, y: p.y + ICON + 8, w, h: 17 },
    ];
  });
  const spots = placeLabels(ends, obstacles);
  const canSelect = (id: string) =>
    onSelect !== undefined && (selectable === undefined || selectable.includes(id));

  return (
    // Wide topologies keep a readable size on a phone and scroll sideways (spec §7.6).
    <figure
      ref={figureRef}
      tabIndex={overflows ? 0 : undefined}
      className={cn('space-y-1 overflow-x-auto', className)}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label="Topology"
        aria-describedby={descId}
        style={{ minWidth: Math.round(width * 0.75) }}
        className="mx-auto block h-auto max-h-[22rem] w-full select-none"
      >
        {topo.links.map((link, i) => {
          const a = pos.get(link.a[0]);
          const b = pos.get(link.b[0]);
          if (!a || !b) return null;
          const k = topo.links.slice(0, i).filter((l) => pos.has(l.a[0]) && pos.has(l.b[0])).length;
          const ea = spots[2 * k]!;
          const eb = spots[2 * k + 1]!;
          return (
            <g key={i} role="img" aria-label={describeLink(topo, link)}>
              <LinkShape a={a} b={b} link={link} />
              <Label p={ea} className="fill-muted">
                {shortInterface(link.a[1])}
              </Label>
              <Label p={eb} className="fill-muted">
                {shortInterface(link.b[1])}
              </Label>
              {link.label && (
                // The subnet goes on the other side of the line from the interface names.
                <Label p={along(a, b, 0.5, 16)} className="font-medium">
                  {link.label}
                </Label>
              )}
            </g>
          );
        })}

        {topo.devices.map((d) => {
          const p = pos.get(d.id)!;
          const active = selected === d.id;
          const tappable = canSelect(d.id);
          return (
            <g
              key={d.id}
              transform={`translate(${p.x} ${p.y})`}
              role={tappable ? 'button' : 'img'}
              tabIndex={tappable ? 0 : undefined}
              aria-label={describeDevice(topo, d.id)}
              aria-pressed={tappable ? active : undefined}
              onClick={tappable ? () => onSelect!(d.id) : undefined}
              onKeyDown={
                tappable
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        onSelect!(d.id);
                      }
                    }
                  : undefined
              }
              className={cn(
                'outline-none',
                tappable && 'cursor-pointer [&:focus-visible_.ring]:stroke-accent',
              )}
            >
              {/* Bigger invisible tap target (spec §7.7: 44 px). */}
              {tappable && <circle r={ICON + 10} className="fill-transparent" />}
              <circle
                r={ICON + 7}
                className={cn('ring fill-none', active ? 'stroke-accent' : 'stroke-transparent')}
                strokeWidth={3}
                strokeDasharray={active ? undefined : '4 4'}
              />
              <DeviceIcon type={d.type} />
              <Label p={{ x: 0, y: ICON + 16 }} className="text-[13px] font-semibold">
                {deviceLabel(d)}
              </Label>
            </g>
          );
        })}

        {(topo.annotations ?? []).map((n, i) => {
          const base =
            typeof n.near === 'string'
              ? (() => {
                  const p = pos.get(n.near);
                  return p ? { x: p.x, y: p.y - ICON - 14 } : undefined;
                })()
              : at(n.near[0], n.near[1]);
          if (!base) return null;
          return (
            <Label key={i} p={base} className={cn('font-semibold', ANNOTATION_TONE[n.kind])}>
              {n.text}
            </Label>
          );
        })}
      </svg>
      <figcaption id={descId} className="sr-only">
        {describeTopology(topo).join(' ')}
      </figcaption>
    </figure>
  );
}
