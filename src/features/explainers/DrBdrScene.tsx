import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import {
  adjacency,
  describeScene,
  ROUTER_IDS,
  type Packet,
  type RouterId,
  type RouterView,
  type Scene,
} from './explainers';

/**
 * The DR/BDR explainer scene: four routers around one switch, as our own SVG (no Cisco icons,
 * spec §7.6). Roles, neighbor states and moving packets come from the step's scene.
 */

interface Point {
  x: number;
  y: number;
}

const W = 400;
const H = 300;
const SW: Point = { x: 200, y: 150 };
const POS: Record<RouterId, Point> = {
  R1: { x: 110, y: 65 },
  R2: { x: 290, y: 65 },
  R3: { x: 110, y: 235 },
  R4: { x: 290, y: 235 },
};
const IDS = Object.keys(POS) as RouterId[];
const R = 22;
/** One packet cycle (two legs each take a fifth of it, see `nd-packet` in globals.css). */
const CYCLE = 3.6;

const isTop = (id: RouterId) => POS[id].y < SW.y;
const isLeft = (id: RouterId) => POS[id].x < SW.x;

function RoleBadge({ id, role }: { id: RouterId; role: RouterView['role'] }) {
  if (!role) return null;
  const w = 66;
  const { x, y } = POS[id];
  const bx = isLeft(id) ? x - R - 8 - w : x + R + 8;
  return (
    <g data-testid={`role-${id}`}>
      <rect
        x={bx}
        y={y - 12}
        width={w}
        height={24}
        rx={12}
        strokeWidth={2}
        className={cn(
          'transition-colors duration-300',
          role === 'DR' && 'fill-accent stroke-accent',
          role === 'BDR' && 'fill-surface stroke-accent',
          role === 'DROTHER' && 'fill-surface stroke-muted',
        )}
      />
      <text
        x={bx + w / 2}
        y={y + 4}
        textAnchor="middle"
        className={cn(
          'text-[11px] font-bold',
          role === 'DR' && 'fill-accent-contrast',
          role === 'BDR' && 'fill-accent',
          role === 'DROTHER' && 'fill-text',
        )}
      >
        {role}
      </text>
    </g>
  );
}

function RouterNode({
  id,
  view,
  focus,
  showValues,
}: {
  id: RouterId;
  view: RouterView;
  focus: boolean;
  showValues: boolean;
}) {
  const { x, y } = POS[id];
  const top = isTop(id);
  const nameY = top ? y - R - 10 : y + R + 18;
  const valuesY = top ? nameY - 16 : nameY + 16;
  return (
    <g className={cn('transition-opacity duration-300', view.down && 'opacity-35')}>
      {focus && !view.down && (
        <circle
          cx={x}
          cy={y}
          r={R + 7}
          strokeWidth={2.5}
          className="fill-none stroke-warning motion-safe:animate-[nd-pulse_1.6s_ease-in-out_infinite]"
        />
      )}
      <g transform={`translate(${x} ${y})`}>
        <circle
          r={R}
          strokeWidth={2.5}
          strokeDasharray={view.ineligible ? '5 4' : undefined}
          className={cn('fill-surface', view.ineligible ? 'stroke-muted' : 'stroke-accent')}
        />
        <g
          className={cn('fill-none', view.ineligible ? 'stroke-muted' : 'stroke-text')}
          strokeWidth={2.2}
          strokeLinecap="round"
        >
          <path d="M-10 -4 L10 -4 M5 -9 L10 -4 L5 1" />
          <path d="M10 4 L-10 4 M-5 -1 L-10 4 L-5 9" />
        </g>
        {view.down && (
          <path
            d="M-15 -15 L15 15 M15 -15 L-15 15"
            strokeWidth={4}
            strokeLinecap="round"
            className="stroke-danger"
          />
        )}
      </g>
      <text x={x} y={nameY} textAnchor="middle" className="fill-text text-[14px] font-semibold">
        {id}
        {view.down ? ' (down)' : ''}
      </text>
      {showValues && (
        <text
          x={x}
          y={valuesY}
          textAnchor="middle"
          className="fill-text font-mono text-[12px]"
          data-testid={`values-${id}`}
        >
          <tspan className={cn(view.ineligible ? 'fill-danger' : 'fill-text', 'font-bold')}>
            pri {view.priority}
          </tspan>
          {` · ${ROUTER_IDS[id]}`}
        </text>
      )}
      <RoleBadge id={id} role={view.down ? undefined : view.role} />
    </g>
  );
}

/** One leg of a packet as a dot moving from `a` to `b`. */
function Dot({ a, b, delay, late }: { a: Point; b: Point; delay: number; late: boolean }) {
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

function PacketDots({ packet, index }: { packet: Packet; index: number }) {
  const base = (packet.late ? CYCLE / 2 : 0) + (index % 2) * 0.08;
  const leg = CYCLE / 5;
  return (
    <g aria-hidden="true">
      <Dot a={POS[packet.from]} b={SW} delay={base} late={!!packet.late} />
      {packet.to.map((to) => (
        <Dot key={to} a={SW} b={POS[to]} delay={base + leg} late={!!packet.late} />
      ))}
    </g>
  );
}

function pairs(): [RouterId, RouterId][] {
  const out: [RouterId, RouterId][] = [];
  IDS.forEach((a, i) => IDS.slice(i + 1).forEach((b) => out.push([a, b])));
  return out;
}

function Adjacencies({ routers }: { routers: Scene['routers'] }) {
  return (
    <g data-testid="adjacencies">
      {pairs().map(([a, b]) => {
        const state = adjacency(routers[a], routers[b]);
        if (!state) return null;
        const p = POS[a];
        const q = POS[b];
        const diagonal = p.x !== q.x && p.y !== q.y;
        // Diagonal labels sit nearer their first router, so the two crossing ones don't overlap.
        const t = diagonal ? 0.3 : 0.5;
        const mx = p.x + (q.x - p.x) * t;
        const my = p.y + (q.y - p.y) * t;
        const full = state === 'FULL';
        return (
          <g key={`${a}-${b}`} data-testid={`adj-${a}-${b}`}>
            <line
              x1={p.x}
              y1={p.y}
              x2={q.x}
              y2={q.y}
              strokeWidth={full ? 3 : 2}
              strokeDasharray={full ? undefined : '6 5'}
              className={full ? 'stroke-success' : 'stroke-muted'}
            />
            <rect
              x={mx - 25}
              y={my - 10}
              width={50}
              height={20}
              rx={6}
              className="fill-surface stroke-border"
            />
            <text
              x={mx}
              y={my + 4}
              textAnchor="middle"
              className={cn('text-[11px] font-bold', full ? 'fill-success' : 'fill-text')}
            >
              {state}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function DrBdrScene({ scene }: { scene: Scene }) {
  const focus = new Set(scene.focus ?? []);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={describeScene(scene)}
      className="mx-auto block h-auto w-full max-w-md"
    >
      {/* Cables to the switch. */}
      <g className={cn('transition-opacity duration-300', scene.adjacencies && 'opacity-25')}>
        {IDS.map((id) => (
          <line
            key={id}
            x1={POS[id].x}
            y1={POS[id].y}
            x2={SW.x}
            y2={SW.y}
            strokeWidth={2}
            className={scene.routers[id].down ? 'stroke-border' : 'stroke-muted'}
          />
        ))}
        <g transform={`translate(${SW.x} ${SW.y})`}>
          <rect
            x={-26}
            y={-16}
            width={52}
            height={32}
            rx={7}
            strokeWidth={2.5}
            className="fill-surface stroke-accent"
          />
          <g className="fill-none stroke-text" strokeWidth={2.2} strokeLinecap="round">
            <path d="M-13 -4 L11 -4 M7 -8 L11 -4 L7 0" />
            <path d="M13 4 L-11 4 M-7 0 L-11 4 L-7 8" />
          </g>
          <text y={32} textAnchor="middle" className="fill-text text-[12px] font-semibold">
            SW1
          </text>
        </g>
      </g>
      {scene.adjacencies && <Adjacencies routers={scene.routers} />}
      {IDS.map((id) => (
        <RouterNode
          key={id}
          id={id}
          view={scene.routers[id]}
          focus={focus.has(id)}
          showValues={!!scene.showValues}
        />
      ))}
      {scene.packets?.map((p, i) => (
        <PacketDots key={`${p.from}-${i}`} packet={p} index={i} />
      ))}
    </svg>
  );
}
