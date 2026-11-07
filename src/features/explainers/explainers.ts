/**
 * Step-by-step explainers (Phase 9 pilot, D-P9-01). An explainer is a short animated story about
 * one protocol mechanism: each step changes the scene a little and says what happened in one or
 * two sentences. The pilot is the OSPF DR/BDR election on one Ethernet segment.
 *
 * Kept as code, not content JSON, while it is a pilot: if Joseph likes the format, the scenes
 * move to the content packs with a schema (asked first, spec §10).
 */

export type RouterId = 'R1' | 'R2' | 'R3' | 'R4';
export type Role = 'DR' | 'BDR' | 'DROTHER';

export interface RouterView {
  priority: number;
  role?: Role;
  /** The router is switched off. */
  down?: boolean;
  /** Priority 0: shown greyed, never DR or BDR. */
  ineligible?: boolean;
}

export interface Packet {
  from: RouterId;
  to: RouterId[];
  /** Shown in the chip under the scene, e.g. "Hello → 224.0.0.5". */
  label: string;
  /** Second half of the animation cycle (a reply or a forward after the first packet). */
  late?: boolean;
}

export interface Scene {
  routers: Record<RouterId, RouterView>;
  /** Show priority and router ID under each router. */
  showValues?: boolean;
  /** Routers the step is about (ringed). */
  focus?: RouterId[];
  packets?: Packet[];
  /** Draw the OSPF neighbor states (FULL / 2-WAY) between routers. */
  adjacencies?: boolean;
}

export interface Check {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
  /** Router changes shown once the answer is checked. */
  reveal?: Partial<Record<RouterId, RouterView>>;
}

export interface Step {
  title: string;
  /** A few short, plain sentences; `code` spans allowed. */
  text: string;
  /** The one thing to remember from this step, shown in a highlighted box. */
  rule?: string;
  scene: Scene;
  /** A config line shown in a terminal box, prompt and command. */
  command?: { prompt: string; line: string };
  check?: Check;
}

export interface Explainer {
  id: string;
  topicId: string;
  title: string;
  summary: string;
  steps: Step[];
}

export const ROUTER_IDS: Record<RouterId, string> = {
  R1: '1.1.1.1',
  R2: '2.2.2.2',
  R3: '3.3.3.3',
  R4: '4.4.4.4',
};

const START: Record<RouterId, RouterView> = {
  R1: { priority: 100 },
  R2: { priority: 1 },
  R3: { priority: 0 },
  R4: { priority: 1 },
};

const ALL: RouterId[] = ['R1', 'R2', 'R3', 'R4'];
const others = (id: RouterId) => ALL.filter((r) => r !== id);

const ELECTED: Record<RouterId, RouterView> = {
  R1: { priority: 100, role: 'DR' },
  R2: { priority: 1, role: 'DROTHER' },
  R3: { priority: 0, role: 'DROTHER', ineligible: true },
  R4: { priority: 1, role: 'BDR' },
};

const DR_BDR: Explainer = {
  id: 'ospf-dr-bdr',
  topicId: 'ospf',
  title: 'DR/BDR election',
  summary: 'Watch four routers pick a DR and a BDR, step by step.',
  steps: [
    {
      title: 'Why pick a leader?',
      text: 'Four routers are connected to the same switch (SW1). If every router shared its routes with every other router, there would be a lot of traffic. So OSPF picks a leader, the DR (Designated Router), and a backup leader, the BDR.',
      rule: 'On a shared Ethernet segment, OSPF elects one DR and one BDR.',
      scene: { routers: START },
    },
    {
      title: 'Routers say Hello',
      text: 'Every router sends a Hello message to `224.0.0.5`. All OSPF routers listen on this address. The Hello tells the others two things: the router’s priority (pri) and its router ID.',
      rule: 'The election uses two values: priority and router ID.',
      scene: {
        routers: START,
        showValues: true,
        packets: ALL.map((id, i) => ({
          from: id,
          to: others(id),
          label: 'Hello → 224.0.0.5',
          late: i % 2 === 1,
        })),
      },
    },
    {
      title: 'Priority 0: not a candidate',
      text: 'R3 has priority 0. A router with priority 0 never becomes DR or BDR. If you don’t change it, every router has priority 1.',
      rule: 'Priority 0 = never DR or BDR. Default priority = 1.',
      scene: {
        routers: { ...START, R3: { priority: 0, ineligible: true } },
        showValues: true,
        focus: ['R3'],
      },
    },
    {
      title: 'Highest priority becomes DR',
      text: 'R1 has priority 100, the highest, so R1 is the DR. Priority is checked first. R1’s router ID (1.1.1.1) is the lowest, but that doesn’t matter here.',
      rule: 'Rule 1: the highest priority wins.',
      scene: {
        routers: {
          ...START,
          R1: { priority: 100, role: 'DR' },
          R3: { priority: 0, ineligible: true },
        },
        showValues: true,
        focus: ['R1'],
      },
    },
    {
      title: 'Same priority? Router ID decides',
      text: 'R2 and R4 both have priority 1. Now the router ID decides: 4.4.4.4 is higher than 2.2.2.2. So R4 becomes the BDR.',
      rule: 'Rule 2: if the priorities are equal, the highest router ID wins.',
      scene: {
        routers: {
          ...START,
          R1: { priority: 100, role: 'DR' },
          R3: { priority: 0, ineligible: true },
          R4: { priority: 1, role: 'BDR' },
        },
        showValues: true,
        focus: ['R2', 'R4'],
      },
    },
    {
      title: 'The rest are DROTHERs',
      text: 'R2 and R3 are not DR or BDR, so they are called DROTHER. A DROTHER becomes a full neighbor (FULL) only with the DR and the BDR. Two DROTHERs stop at 2-WAY: they see each other, but they don’t swap route information directly.',
      rule: 'DROTHER with DR or BDR = FULL. DROTHER with DROTHER = 2-WAY.',
      scene: { routers: ELECTED, adjacencies: true, focus: ['R2', 'R3'] },
    },
    {
      title: 'Changes go through the DR',
      text: 'R2 learns about a change. It sends the update to `224.0.0.6`, where only the DR and the BDR listen. Then the DR sends it on to all routers at `224.0.0.5`.',
      rule: '224.0.0.6 = DR and BDR only. 224.0.0.5 = all OSPF routers.',
      scene: {
        routers: ELECTED,
        focus: ['R2', 'R1'],
        packets: [
          { from: 'R2', to: ['R1', 'R4'], label: 'R2: update → 224.0.0.6' },
          { from: 'R1', to: ['R2', 'R3', 'R4'], label: 'R1 (DR): update → 224.0.0.5', late: true },
        ],
      },
    },
    {
      title: 'A higher priority later changes nothing',
      text: 'We give R2 priority 255 with the command below. But R1 stays DR and R4 stays BDR. A new, higher priority does not take the job from a DR that is already working.',
      rule: 'The election is not preemptive: the DR keeps its job.',
      command: { prompt: 'R2(config-if)#', line: 'ip ospf priority 255' },
      scene: {
        routers: { ...ELECTED, R2: { priority: 255, role: 'DROTHER' } },
        showValues: true,
        focus: ['R2'],
      },
    },
    {
      title: 'The DR goes down',
      text: 'R1 stops working. The others notice when R1’s dead timer runs out. The BDR (R4) becomes the new DR. Then a new BDR is chosen: R2 wins with priority 255.',
      rule: 'DR fails → the BDR becomes DR → a new BDR is elected.',
      scene: {
        routers: {
          R1: { priority: 100, down: true },
          R2: { priority: 255, role: 'BDR' },
          R3: { priority: 0, role: 'DROTHER', ineligible: true },
          R4: { priority: 1, role: 'DR' },
        },
        showValues: true,
        adjacencies: true,
        focus: ['R4', 'R2'],
      },
    },
    {
      title: 'Quick check',
      text: 'R1 comes back up, still with priority 100.',
      scene: {
        routers: {
          R1: { priority: 100 },
          R2: { priority: 255, role: 'BDR' },
          R3: { priority: 0, role: 'DROTHER', ineligible: true },
          R4: { priority: 1, role: 'DR' },
        },
        showValues: true,
        focus: ['R1'],
      },
      check: {
        question: 'What is R1’s role now?',
        options: ['DR', 'BDR', 'DROTHER'],
        answer: 2,
        explanation:
          'The election is not preemptive: R4 stays DR and R2 stays BDR, so R1 becomes a DROTHER.',
        reveal: { R1: { priority: 100, role: 'DROTHER' } },
      },
    },
  ],
};

export const EXPLAINERS: Explainer[] = [DR_BDR];

export function explainersForTopic(topicId: string): Explainer[] {
  return EXPLAINERS.filter((e) => e.topicId === topicId);
}

export function findExplainer(id: string): Explainer | undefined {
  return EXPLAINERS.find((e) => e.id === id);
}

/** The OSPF neighbor state two routers on the segment end in (FULL, or 2-WAY between DROTHERs). */
export function adjacency(a: RouterView, b: RouterView): 'FULL' | '2-WAY' | undefined {
  if (a.down || b.down || !a.role || !b.role) return undefined;
  return a.role === 'DROTHER' && b.role === 'DROTHER' ? '2-WAY' : 'FULL';
}

/** A sentence for screen readers: who has which role and which routers are down. */
export function describeScene(scene: Scene): string {
  const parts = ALL.map((id) => {
    const v = scene.routers[id];
    if (v.down) return `${id} is down`;
    const values = scene.showValues ? ` (priority ${v.priority}, router ID ${ROUTER_IDS[id]})` : '';
    return `${id}${values}${v.role ? `: ${v.role}` : ''}`;
  });
  return `Four routers on one switch. ${parts.join('; ')}.`;
}
