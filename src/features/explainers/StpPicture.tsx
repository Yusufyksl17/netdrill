import { cn } from '@/lib/utils';
import { CYCLE, Dot, FocusRing, SwitchGlyph, type Point } from './sceneParts';
import {
  describeStp,
  LINK_COST,
  LINKS,
  PORT_NAMES,
  type PortKey,
  type PortRole,
  type StpScene,
  type SwitchId,
} from './stp';

/** The STP explainer picture (D-P9-04): three switches, port roles at each end of a link. */

const W = 400;
const H = 335;
const POS: Record<SwitchId, Point> = {
  SW1: { x: 200, y: 78 },
  SW2: { x: 72, y: 245 },
  SW3: { x: 328, y: 245 },
};
const IDS = Object.keys(POS) as SwitchId[];

const ROLE_STYLE: Record<PortRole, { letter: string; circle: string; text: string }> = {
  root: { letter: 'R', circle: 'fill-accent stroke-accent', text: 'fill-accent-contrast' },
  designated: { letter: 'D', circle: 'fill-success stroke-success', text: 'fill-bg' },
  blocked: { letter: '✕', circle: 'fill-danger stroke-danger', text: 'fill-bg' },
};

const along = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

function PortMark({ port, role }: { port: PortKey; role: PortRole }) {
  const [from, to] = port.split('>') as [SwitchId, SwitchId];
  const at = along(POS[from], POS[to], 0.3);
  const style = ROLE_STYLE[role];
  // The interface name sits beside the mark, away from the link.
  const side =
    POS[to].y === POS[from].y
      ? { dx: 0, dy: -20 }
      : {
          dx: at.x < POS[from].x || (at.x === POS[from].x && POS[to].x < POS[from].x) ? -30 : 30,
          dy: 4,
        };
  return (
    <g data-testid={`port-${port}`} data-role={role}>
      <circle cx={at.x} cy={at.y} r={11} strokeWidth={2} className={style.circle} />
      <text
        x={at.x}
        y={at.y + 4}
        textAnchor="middle"
        className={cn('text-[12px] font-bold', style.text)}
      >
        {style.letter}
      </text>
      <text
        x={at.x + side.dx}
        y={at.y + side.dy}
        textAnchor="middle"
        className="fill-text font-mono text-[11px]"
      >
        {PORT_NAMES[port]}
      </text>
    </g>
  );
}

export function StpPicture({ scene }: { scene: StpScene }) {
  const focus = new Set(scene.focus ?? []);
  const blocked = (a: SwitchId, b: SwitchId) =>
    scene.ports?.[`${a}>${b}` as PortKey] === 'blocked' ||
    scene.ports?.[`${b}>${a}` as PortKey] === 'blocked';
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={describeStp(scene)}
      className="mx-auto block h-auto w-full max-w-md"
    >
      {LINKS.map(([a, b]) => (
        <line
          key={`${a}-${b}`}
          x1={POS[a].x}
          y1={POS[a].y}
          x2={POS[b].x}
          y2={POS[b].y}
          strokeWidth={3}
          strokeDasharray={blocked(a, b) ? '7 6' : undefined}
          className={blocked(a, b) ? 'stroke-danger/70' : 'stroke-muted'}
        />
      ))}
      {scene.showCosts &&
        LINKS.map(([a, b]) => {
          const m = along(POS[a], POS[b], 0.5);
          return (
            <g key={`cost-${a}-${b}`}>
              <rect
                x={m.x - 26}
                y={m.y - 11}
                width={52}
                height={22}
                rx={6}
                className="fill-surface stroke-border"
              />
              <text
                x={m.x}
                y={m.y + 4}
                textAnchor="middle"
                className="fill-text text-[11px] font-semibold"
              >
                cost {LINK_COST}
              </text>
            </g>
          );
        })}
      {IDS.map((id) => {
        const v = scene.switches[id];
        const top = POS[id].y < 150;
        const nameY = top ? POS[id].y - 44 : POS[id].y + 54;
        const idY = top ? nameY - 16 : nameY + 16;
        // The ROOT badge sits beside the name, on the side toward the middle of the picture.
        const badgeX = POS[id].x + (POS[id].x > W / 2 ? -50 : 50);
        return (
          <g key={id} data-testid={`switch-${id}`}>
            {focus.has(id) && <FocusRing at={POS[id]} r={38} />}
            <SwitchGlyph at={POS[id]} accent={v.root} />
            <text
              x={POS[id].x}
              y={nameY}
              textAnchor="middle"
              className="fill-text text-[14px] font-semibold"
            >
              {id}
            </text>
            {v.root && (
              <g data-testid={`root-${id}`}>
                <rect
                  x={badgeX - 25}
                  y={nameY - 15}
                  width={50}
                  height={22}
                  rx={11}
                  className="fill-warning stroke-warning"
                />
                <text
                  x={badgeX}
                  y={nameY}
                  textAnchor="middle"
                  className="fill-bg text-[11px] font-bold"
                >
                  ROOT
                </text>
              </g>
            )}
            {scene.showIds && (
              <text
                x={POS[id].x}
                y={idY}
                textAnchor="middle"
                className="fill-text font-mono text-[11px]"
              >
                <tspan className="font-bold">{v.priority}</tspan> · {v.mac}
              </text>
            )}
          </g>
        );
      })}
      {(Object.entries(scene.ports ?? {}) as [PortKey, PortRole][]).map(([port, role]) => (
        <PortMark key={port} port={port} role={role} />
      ))}
      {scene.packets?.map((p, i) => (
        <g key={`${p.from}-${i}`} aria-hidden="true">
          {p.to.map((to) => (
            <Dot
              key={to}
              a={POS[p.from]}
              b={POS[to]}
              delay={(p.late ? CYCLE / 2 : 0) + i * 0.15}
              late={!!p.late}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

/** The key under the picture: what R, D and ✕ mean. */
export function StpLegend({ scene }: { scene: StpScene }) {
  const roles = new Set(Object.values(scene.ports ?? {}));
  if (roles.size === 0) return null;
  const items: [PortRole, string][] = [
    ['root', 'Root port'],
    ['designated', 'Designated'],
    ['blocked', 'Blocked'],
  ];
  return (
    <ul className="flex flex-wrap justify-center gap-2 text-xs" aria-label="Port roles">
      {items
        .filter(([r]) => roles.has(r))
        .map(([r, label]) => (
          <li
            key={r}
            className="flex items-center gap-1.5 rounded-full border bg-surface px-2.5 py-1"
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-4 items-center justify-center rounded-full text-[10px] font-bold',
                r === 'root' && 'bg-accent text-accent-contrast',
                r === 'designated' && 'bg-success text-bg',
                r === 'blocked' && 'bg-danger text-bg',
              )}
            >
              {ROLE_STYLE[r].letter}
            </span>
            {label}
          </li>
        ))}
    </ul>
  );
}
