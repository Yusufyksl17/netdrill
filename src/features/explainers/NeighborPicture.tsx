import { cn } from '@/lib/utils';
import {
  PEER_IDS,
  STATE_ORDER,
  type NeighborScene,
  type NeighborState,
  type PeerId,
} from './neighbor';
import { CYCLE, Dot, FocusRing, RouterGlyph, type Point } from './sceneParts';

/** The OSPF neighbor states picture (D-P9-04): two routers and the state each one is in. */

const W = 400;
const H = 210;
const POS: Record<PeerId, Point> = { R1: { x: 90, y: 92 }, R2: { x: 310, y: 92 } };
const IDS: PeerId[] = ['R1', 'R2'];

const STATE_LABEL: Record<NeighborState, string> = {
  DOWN: 'Down',
  INIT: 'Init',
  '2-WAY': '2-Way',
  EXSTART: 'ExStart',
  EXCHANGE: 'Exchange',
  LOADING: 'Loading',
  FULL: 'Full',
};

function describeNeighbor(scene: NeighborScene): string {
  return `Two routers on one link. ${IDS.map(
    (id) =>
      `${id} (router ID ${PEER_IDS[id]}) is in ${STATE_LABEL[scene.states[id]]}${scene.master === id ? ', master' : ''}`,
  ).join('; ')}.`;
}

export function NeighborPicture({ scene }: { scene: NeighborScene }) {
  const focus = new Set(scene.focus ?? []);
  return (
    <div className="space-y-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={describeNeighbor(scene)}
        className="mx-auto block h-auto w-full max-w-md"
      >
        <line
          x1={POS.R1.x}
          y1={POS.R1.y}
          x2={POS.R2.x}
          y2={POS.R2.y}
          strokeWidth={3}
          className={scene.states.R1 === 'FULL' ? 'stroke-success' : 'stroke-muted'}
        />
        {IDS.map((id) => {
          const state = scene.states[id];
          const p = POS[id];
          return (
            <g key={id}>
              {focus.has(id) && <FocusRing at={p} r={30} />}
              <RouterGlyph at={p} />
              <text
                x={p.x}
                y={p.y - 46}
                textAnchor="middle"
                className="fill-text text-[14px] font-semibold"
              >
                {id}
              </text>
              <text
                x={p.x}
                y={p.y - 32}
                textAnchor="middle"
                className="fill-text font-mono text-[11px]"
              >
                RID {PEER_IDS[id]}
              </text>
              {scene.master === id && (
                <g>
                  <rect
                    x={p.x - 28}
                    y={p.y + 28}
                    width={56}
                    height={18}
                    rx={9}
                    className="fill-warning"
                  />
                  <text
                    x={p.x}
                    y={p.y + 41}
                    textAnchor="middle"
                    className="fill-bg text-[10px] font-bold"
                  >
                    MASTER
                  </text>
                </g>
              )}
              <g data-testid={`state-${id}`}>
                <rect
                  x={p.x - 50}
                  y={p.y + 54}
                  width={100}
                  height={30}
                  rx={15}
                  strokeWidth={2}
                  className={cn(
                    state === 'FULL'
                      ? 'fill-success stroke-success'
                      : state === 'DOWN'
                        ? 'fill-surface stroke-muted'
                        : 'fill-surface stroke-accent',
                  )}
                />
                <text
                  x={p.x}
                  y={p.y + 74}
                  textAnchor="middle"
                  className={cn(
                    'text-[14px] font-bold',
                    state === 'FULL' ? 'fill-bg' : 'fill-text',
                  )}
                >
                  {STATE_LABEL[state]}
                </text>
              </g>
            </g>
          );
        })}
        {scene.packets?.map((pk, i) => (
          <g key={`${pk.from}-${i}`} aria-hidden="true">
            <Dot
              a={POS[pk.from]}
              b={POS[pk.from === 'R1' ? 'R2' : 'R1']}
              delay={pk.late ? CYCLE / 2 : 0}
              late={!!pk.late}
            />
          </g>
        ))}
      </svg>
      <ol
        className="flex flex-wrap justify-center gap-1 text-[11px]"
        aria-label="All states in order"
      >
        {STATE_ORDER.map((s) => {
          const on = IDS.some((id) => scene.states[id] === s);
          return (
            <li
              key={s}
              className={cn(
                'rounded-full border px-2 py-0.5',
                on ? 'border-accent bg-accent/15 font-semibold text-text' : 'text-muted',
              )}
            >
              {STATE_LABEL[s]}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
