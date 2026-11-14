/** The STP root bridge and port roles explainer (D-P9-04): three switches in a triangle. */

import type { Explainer, PacketLike } from './explainers';

export type SwitchId = 'SW1' | 'SW2' | 'SW3';
export type PortRole = 'root' | 'designated' | 'blocked';
/** One end of a link: the switch and the neighbor it faces. */
export type PortKey = 'SW1>SW2' | 'SW1>SW3' | 'SW2>SW1' | 'SW2>SW3' | 'SW3>SW1' | 'SW3>SW2';

export interface SwitchView {
  /** Bridge priority as shown by IOS (configured value + VLAN number). */
  priority: number;
  mac: string;
  root?: boolean;
}

export interface StpPacket extends PacketLike {
  from: SwitchId;
  to: SwitchId[];
}

export interface StpScene {
  switches: Record<SwitchId, SwitchView>;
  /** Show bridge ID (priority + MAC) under each switch. */
  showIds?: boolean;
  /** Show the cost of each link. */
  showCosts?: boolean;
  /** Port roles drawn at the end of each link. */
  ports?: Partial<Record<PortKey, PortRole>>;
  focus?: SwitchId[];
  packets?: StpPacket[];
}

/** Interface names: Gi0/1 faces the first other switch, Gi0/2 the second. */
export const PORT_NAMES: Record<PortKey, string> = {
  'SW1>SW2': 'Gi0/1',
  'SW1>SW3': 'Gi0/2',
  'SW2>SW1': 'Gi0/1',
  'SW2>SW3': 'Gi0/2',
  'SW3>SW1': 'Gi0/1',
  'SW3>SW2': 'Gi0/2',
};

export const LINKS: [SwitchId, SwitchId][] = [
  ['SW1', 'SW2'],
  ['SW1', 'SW3'],
  ['SW2', 'SW3'],
];

/** 1 Gbps links: IEEE 802.1D short path cost 4. */
export const LINK_COST = 4;

const DEFAULT: Record<SwitchId, SwitchView> = {
  SW1: { priority: 32769, mac: '0000.0000.1111' },
  SW2: { priority: 32769, mac: '0000.0000.2222' },
  SW3: { priority: 32769, mac: '0000.0000.3333' },
};

const ROOT_SW1: Record<SwitchId, SwitchView> = {
  ...DEFAULT,
  SW1: { ...DEFAULT.SW1, root: true },
};

const ROOT_SW3: Record<SwitchId, SwitchView> = {
  SW1: DEFAULT.SW1,
  SW2: DEFAULT.SW2,
  SW3: { priority: 4097, mac: '0000.0000.3333', root: true },
};

const SW1_ROOT_PORTS: StpScene['ports'] = {
  'SW1>SW2': 'designated',
  'SW1>SW3': 'designated',
  'SW2>SW1': 'root',
  'SW3>SW1': 'root',
  'SW2>SW3': 'designated',
  'SW3>SW2': 'blocked',
};

export const STP_ROOT: Explainer & { kind: 'stp' } = {
  kind: 'stp',
  id: 'stp-root',
  topicId: 'stp',
  title: 'Root bridge and port roles',
  summary: 'See how STP picks a root bridge and which port it blocks.',
  steps: [
    {
      title: 'Why STP?',
      text: 'Three switches are connected in a triangle. Without STP, a broadcast would go round this loop forever and bring the network down. STP turns off (blocks) one port, so there is only one path between any two switches.',
      rule: 'STP blocks ports so that the network has no loops.',
      scene: { switches: DEFAULT },
    },
    {
      title: 'Switches send BPDUs',
      text: 'Every switch sends BPDU messages with its bridge ID. The bridge ID is the priority plus the MAC address. The default priority is 32768 plus the VLAN number, so 32769 in VLAN 1.',
      rule: 'Bridge ID = priority + MAC address.',
      scene: {
        switches: DEFAULT,
        showIds: true,
        packets: (['SW1', 'SW2', 'SW3'] as const).map((id, i) => ({
          from: id,
          to: (['SW1', 'SW2', 'SW3'] as const).filter((x) => x !== id),
          label: 'BPDU',
          late: i === 1,
        })),
      },
    },
    {
      title: 'Lowest bridge ID becomes root',
      text: 'All three have priority 32769, so the MAC address decides. SW1 has the lowest MAC (…1111), so SW1 is the root bridge.',
      rule: 'Lowest priority wins. If the priorities are equal, the lowest MAC wins.',
      scene: { switches: ROOT_SW1, showIds: true, focus: ['SW1'] },
    },
    {
      title: 'Root bridge ports are designated',
      text: 'Every port on the root bridge is a designated port. Designated ports forward traffic.',
      rule: 'All ports on the root bridge are designated (forwarding).',
      scene: {
        switches: ROOT_SW1,
        showIds: true,
        focus: ['SW1'],
        ports: { 'SW1>SW2': 'designated', 'SW1>SW3': 'designated' },
      },
    },
    {
      title: 'Root ports: the cheapest way to the root',
      text: 'Every other switch picks one root port: the port with the lowest total cost to the root. Each link here is 1 Gbps, cost 4. For SW2, the direct link to SW1 costs 4; the way through SW3 costs 8. So Gi0/1 is the root port. The same happens on SW3.',
      rule: 'Each non-root switch has one root port: the lowest cost to the root.',
      scene: {
        switches: ROOT_SW1,
        showCosts: true,
        focus: ['SW2', 'SW3'],
        ports: {
          'SW1>SW2': 'designated',
          'SW1>SW3': 'designated',
          'SW2>SW1': 'root',
          'SW3>SW1': 'root',
        },
      },
    },
    {
      title: 'One designated port per link, the other blocks',
      text: 'The link between SW2 and SW3 needs one designated port. Both switches are 4 away from the root, a tie. The lower bridge ID wins: SW2. So SW2 Gi0/2 is designated and SW3 Gi0/2 is blocked. The loop is broken.',
      rule: 'On a tie, the switch with the lower bridge ID gets the designated port. The other port blocks.',
      scene: {
        switches: ROOT_SW1,
        showIds: true,
        focus: ['SW2', 'SW3'],
        ports: SW1_ROOT_PORTS,
      },
    },
    {
      title: 'A lower priority takes over',
      text: 'Now we give SW3 priority 4096 (4097 with VLAN 1). Its bridge ID is now the lowest, so SW3 takes over as the new root bridge. Unlike the OSPF DR, the STP root election is preemptive.',
      rule: 'STP is preemptive: a switch with a better bridge ID takes over as root.',
      command: { prompt: 'SW3(config)#', line: 'spanning-tree vlan 1 priority 4096' },
      scene: {
        switches: ROOT_SW3,
        showIds: true,
        focus: ['SW3'],
        ports: { 'SW3>SW1': 'designated', 'SW3>SW2': 'designated' },
      },
    },
    {
      title: 'Quick check',
      text: 'SW3 is the root now. SW1 and SW2 use their links to SW3 as root ports. The link between SW1 and SW2 is a tie again (cost 4 each).',
      scene: {
        switches: ROOT_SW3,
        showIds: true,
        ports: {
          'SW3>SW1': 'designated',
          'SW3>SW2': 'designated',
          'SW1>SW3': 'root',
          'SW2>SW3': 'root',
        },
      },
      check: {
        question: 'Which port is blocked now?',
        options: ['SW1 Gi0/1', 'SW2 Gi0/1', 'SW3 Gi0/2'],
        answer: 1,
        explanation:
          'SW1 and SW2 tie on cost; SW1 has the lower bridge ID (same priority, lower MAC), so SW1 Gi0/1 is designated and SW2 Gi0/1 blocks.',
        reveal: (s) => ({
          ...s,
          ports: { ...s.ports, 'SW1>SW2': 'designated', 'SW2>SW1': 'blocked' },
          focus: ['SW2'],
        }),
      },
    },
  ],
};

const SWITCHES: SwitchId[] = ['SW1', 'SW2', 'SW3'];

/** A sentence for screen readers: root, bridge IDs and port roles. */
export function describeStp(scene: StpScene): string {
  const parts = SWITCHES.map((id) => {
    const v = scene.switches[id];
    const ports = (Object.keys(PORT_NAMES) as PortKey[])
      .filter((k) => k.startsWith(`${id}>`) && scene.ports?.[k])
      .map((k) => `${PORT_NAMES[k]} ${scene.ports![k]}`);
    return `${id}${v.root ? ' (root bridge)' : ''}${scene.showIds ? `, priority ${v.priority}, MAC ${v.mac}` : ''}${ports.length ? `: ${ports.join(', ')}` : ''}`;
  });
  return `Three switches in a triangle. ${parts.join('; ')}.`;
}
