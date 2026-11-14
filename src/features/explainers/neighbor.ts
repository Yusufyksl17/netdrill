/** The OSPF neighbor states explainer (D-P9-04): two routers from Down to Full. */

import type { Explainer, PacketLike } from './explainers';

export type PeerId = 'R1' | 'R2';

export type NeighborState = 'DOWN' | 'INIT' | '2-WAY' | 'EXSTART' | 'EXCHANGE' | 'LOADING' | 'FULL';

export const STATE_ORDER: NeighborState[] = [
  'DOWN',
  'INIT',
  '2-WAY',
  'EXSTART',
  'EXCHANGE',
  'LOADING',
  'FULL',
];

export interface NeighborPacket extends PacketLike {
  from: PeerId;
}

export interface NeighborScene {
  /** The state each router has for the other one. */
  states: Record<PeerId, NeighborState>;
  packets?: NeighborPacket[];
  /** The master in ExStart/Exchange. */
  master?: PeerId;
  focus?: PeerId[];
}

export const PEER_IDS: Record<PeerId, string> = { R1: '1.1.1.1', R2: '2.2.2.2' };

const both = (s: NeighborState): Record<PeerId, NeighborState> => ({ R1: s, R2: s });

export const OSPF_NEIGHBOR: Explainer & { kind: 'neighbor' } = {
  kind: 'neighbor',
  id: 'ospf-neighbor-states',
  topicId: 'ospf',
  title: 'Neighbor states',
  summary: 'From Down to Full: how two OSPF routers become neighbors.',
  steps: [
    {
      title: 'Down',
      text: 'R1 and R2 are connected and OSPF is running on both. They have not heard from each other yet, so the state is Down.',
      rule: 'Down → Init → 2-Way → ExStart → Exchange → Loading → Full.',
      scene: { states: both('DOWN') },
    },
    {
      title: 'Init: “I hear you”',
      text: 'R1 sends a Hello to `224.0.0.5`. R2 receives it, but R1 does not know R2 yet, so R2’s router ID is not in that Hello. R2 is in Init.',
      rule: 'Init = I got a Hello, but my router ID is not in it yet.',
      scene: {
        states: { R1: 'DOWN', R2: 'INIT' },
        packets: [{ from: 'R1', label: 'Hello (seen: nobody)' }],
        focus: ['R2'],
      },
    },
    {
      title: '2-Way: “you hear me too”',
      text: 'R2 answers with a Hello that lists R1’s router ID. R1 sees itself in it and goes to 2-Way. R1’s next Hello lists R2, so R2 goes to 2-Way too.',
      rule: '2-Way = each router sees its own router ID in the other’s Hello.',
      scene: {
        states: both('2-WAY'),
        packets: [
          { from: 'R2', label: 'Hello (seen: 1.1.1.1)' },
          { from: 'R1', label: 'Hello (seen: 2.2.2.2)', late: true },
        ],
      },
    },
    {
      title: 'The Hellos must match',
      text: 'They only become neighbors if their Hellos agree on: the area, the subnet and mask, the Hello and Dead timers, and the authentication. If one of these differs, they ignore each other. On Ethernet, the DR and BDR are elected at 2-Way.',
      rule: 'Same area, subnet, Hello/Dead timers and authentication, or no neighbor.',
      scene: { states: both('2-WAY') },
    },
    {
      title: 'ExStart: who leads?',
      text: 'To swap their databases, they first agree who starts. The router with the higher router ID is the master: R2 (2.2.2.2).',
      rule: 'ExStart: the higher router ID becomes master.',
      scene: { states: both('EXSTART'), master: 'R2', focus: ['R2'] },
    },
    {
      title: 'Exchange: compare the lists',
      text: 'They send DBD packets: a short list of every LSA each one has, like a table of contents. If the interface MTUs differ, they get stuck in ExStart or Exchange.',
      rule: 'Exchange: DBD packets list the LSAs each router has.',
      scene: {
        states: both('EXCHANGE'),
        master: 'R2',
        packets: [
          { from: 'R2', label: 'DBD' },
          { from: 'R1', label: 'DBD', late: true },
        ],
      },
    },
    {
      title: 'Loading: ask for what is missing',
      text: 'R1 sees LSAs it does not have and asks for them with an LSR. R2 sends them in an LSU, and R1 confirms with an LSAck.',
      rule: 'Loading: LSR asks, LSU answers, LSAck confirms.',
      scene: {
        states: both('LOADING'),
        packets: [
          { from: 'R1', label: 'LSR' },
          { from: 'R2', label: 'LSU', late: true },
        ],
      },
    },
    {
      title: 'Full',
      text: 'Both databases are now the same. R1 and R2 are fully adjacent and each can calculate its routes. They keep sending Hellos to stay neighbors.',
      rule: 'Full = the databases are in sync.',
      scene: { states: both('FULL') },
    },
    {
      title: 'Quick check',
      text: 'On R2 the Hello timer is changed to 5 seconds. R1 keeps the default of 10.',
      command: { prompt: 'R2(config-if)#', line: 'ip ospf hello-interval 5' },
      scene: { states: both('FULL'), focus: ['R2'] },
      check: {
        question: 'What happens to the neighborship?',
        options: ['It stays Full', 'It drops to 2-Way', 'They stop being neighbors'],
        answer: 2,
        explanation:
          'Hello and Dead timers must match. The Hellos are now ignored, the Dead timer runs out and the neighbor is removed.',
        reveal: (s) => ({ ...s, states: both('DOWN'), focus: [] }),
      },
    },
  ],
};
