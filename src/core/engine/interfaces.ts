import type { DeviceModel } from './types';

/**
 * Interface name parsing and normalisation (spec App. C.2, C.3).
 */

export type InterfaceType =
  | 'FastEthernet'
  | 'GigabitEthernet'
  | 'TenGigabitEthernet'
  | 'Ethernet'
  | 'Serial'
  | 'Loopback'
  | 'Port-channel'
  | 'Vlan';

const TYPES: InterfaceType[] = [
  'FastEthernet',
  'GigabitEthernet',
  'TenGigabitEthernet',
  'Ethernet',
  'Serial',
  'Loopback',
  'Port-channel',
  'Vlan',
];

/** Shortest accepted prefix per type (spec App. C.2). These never overlap, so resolution is unique. */
const MIN_PREFIX: Record<InterfaceType, string> = {
  FastEthernet: 'f',
  GigabitEthernet: 'g',
  TenGigabitEthernet: 'te',
  Ethernet: 'e',
  Serial: 's',
  Loopback: 'lo',
  'Port-channel': 'po',
  Vlan: 'vl',
};

/** Interface types whose numbers are plain integers (no slot/port). */
const LOGICAL: InterfaceType[] = ['Loopback', 'Port-channel', 'Vlan'];

interface PortRange {
  /** Fixed leading numbers, e.g. [0] for 0/1–24 or [1, 0] for 1/0/1–24. */
  prefix: number[];
  first: number;
  last: number;
}

interface ModelInfo {
  physical: Partial<Record<InterfaceType, PortRange[]>>;
  logical: InterfaceType[];
  /** Routed physical interfaces accept subinterfaces (`g0/0.10`). */
  subinterfaces: boolean;
}

/** Built-in device models (spec App. C.3). */
export const MODEL_INTERFACES: Record<DeviceModel, ModelInfo> = {
  c2960: {
    physical: {
      FastEthernet: [{ prefix: [0], first: 1, last: 24 }],
      GigabitEthernet: [{ prefix: [0], first: 1, last: 2 }],
    },
    logical: ['Vlan', 'Port-channel', 'Loopback'],
    subinterfaces: false,
  },
  c3560: {
    physical: {
      FastEthernet: [{ prefix: [0], first: 1, last: 24 }],
      GigabitEthernet: [{ prefix: [0], first: 1, last: 2 }],
    },
    logical: ['Vlan', 'Port-channel', 'Loopback'],
    subinterfaces: false,
  },
  c3650: {
    physical: {
      GigabitEthernet: [
        { prefix: [1, 0], first: 1, last: 24 },
        { prefix: [1, 1], first: 1, last: 4 },
      ],
    },
    logical: ['Vlan', 'Port-channel', 'Loopback'],
    subinterfaces: false,
  },
  isr2911: {
    physical: {
      GigabitEthernet: [{ prefix: [0], first: 0, last: 2 }],
      Serial: [
        { prefix: [0, 0], first: 0, last: 1 },
        { prefix: [0, 1], first: 0, last: 1 },
      ],
    },
    logical: ['Loopback'],
    subinterfaces: true,
  },
  isr4321: {
    physical: { GigabitEthernet: [{ prefix: [0, 0], first: 0, last: 1 }] },
    logical: ['Loopback'],
    subinterfaces: true,
  },
  host: { physical: {}, logical: [], subinterfaces: false },
};

const LOGICAL_MAX: Record<string, number> = {
  Loopback: 2147483647,
  'Port-channel': 128,
  Vlan: 4094,
};

/** Interface types that exist on a model (all types when the model is unknown). */
export function typesFor(model?: DeviceModel): InterfaceType[] {
  if (!model) return TYPES;
  const info = MODEL_INTERFACES[model];
  return TYPES.filter((t) => t in info.physical || info.logical.includes(t));
}

/** Resolve a typed type prefix (`g`, `gig`, `fa`) to the canonical type name. */
export function resolveType(text: string, model?: DeviceModel): InterfaceType | undefined {
  const t = text.toLowerCase();
  return typesFor(model).find(
    (type) => type.toLowerCase().startsWith(t) && t.startsWith(MIN_PREFIX[type]),
  );
}

export interface ParsedInterface {
  type: InterfaceType;
  /** Numbers as typed, e.g. [0, 1] for 0/1. */
  numbers: number[];
  subinterface?: number;
  canonical: string;
}

const NUMBER_PART = /^(\d+(?:\/\d+){0,2})(?:\.(\d+))?$/;

/** Check that numbers exist on the model. */
function existsOnModel(
  type: InterfaceType,
  numbers: number[],
  sub: number | undefined,
  model?: DeviceModel,
): boolean {
  if (LOGICAL.includes(type)) {
    if (numbers.length !== 1 || sub !== undefined) return false;
    const n = numbers[0]!;
    const min = type === 'Loopback' ? 0 : 1;
    return n >= min && n <= LOGICAL_MAX[type]!;
  }
  if (!model) return numbers.length >= 1;
  const info = MODEL_INTERFACES[model];
  if (sub !== undefined && (!info.subinterfaces || sub < 1 || sub > 4294967295)) return false;
  const ranges = info.physical[type];
  if (!ranges) return false;
  return ranges.some(
    (r) =>
      numbers.length === r.prefix.length + 1 &&
      r.prefix.every((p, i) => numbers[i] === p) &&
      numbers[numbers.length - 1]! >= r.first &&
      numbers[numbers.length - 1]! <= r.last,
  );
}

/**
 * Parse an interface name. Accepts `g0/1`, `Gi0/1`, `gig 0/1` (pass the two parts as one string
 * joined by a space) and `GigabitEthernet0/1`. Returns undefined when it is not a valid interface
 * on this model.
 */
export function parseInterface(text: string, model?: DeviceModel): ParsedInterface | undefined {
  const m = /^([A-Za-z-]+)\s*(\S+)$/.exec(text.trim());
  if (!m) return undefined;
  const type = resolveType(m[1]!, model);
  if (!type) return undefined;
  const num = NUMBER_PART.exec(m[2]!);
  if (!num) return undefined;
  const numbers = num[1]!.split('/').map(Number);
  const sub = num[2] !== undefined ? Number(num[2]) : undefined;
  if (!existsOnModel(type, numbers, sub, model)) return undefined;
  const canonical = `${type}${numbers.join('/')}${sub !== undefined ? `.${sub}` : ''}`;
  return { type, numbers, subinterface: sub, canonical };
}

/** IOS accepts at most five comma-separated groups in one `interface range` (VERIFY V-012). */
const MAX_RANGE_GROUPS = 5;

export type InterfaceRangeResult =
  { ok: true; value: string; members: string[] } | { ok: false; offset: number };

interface Member {
  type: InterfaceType;
  /** Numbers before the last one, e.g. [0] for 0/1. */
  prefix: number[];
  last: number;
}

function memberName(m: Member): string {
  return `${m.type}${[...m.prefix, m.last].join('/')}`;
}

function compareMembers(a: Member, b: Member): number {
  const t = TYPES.indexOf(a.type) - TYPES.indexOf(b.type);
  if (t !== 0) return t;
  const an = [...a.prefix, a.last];
  const bn = [...b.prefix, b.last];
  for (let i = 0; i < Math.max(an.length, bn.length); i++) {
    const d = (an[i] ?? -1) - (bn[i] ?? -1);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * Parse an `interface range` list such as `f0/1 - 4 , f0/6` or `g1/0/1-2,g1/0/5`.
 * The canonical form lists the member interfaces sorted and merged into ranges, with spaces
 * around `-` and `,` (spec App. C.2), so equal sets of interfaces give equal text.
 * On failure, `offset` is the character offset of the bad group in `text`.
 */
export function parseInterfaceRangeDetailed(
  text: string,
  model?: DeviceModel,
): InterfaceRangeResult {
  const groups: { text: string; start: number }[] = [];
  let from = 0;
  for (const piece of text.split(',')) {
    const lead = piece.length - piece.trimStart().length;
    groups.push({ text: piece.trim(), start: from + lead });
    from += piece.length + 1;
  }
  if (groups.length > MAX_RANGE_GROUPS) {
    return { ok: false, offset: groups[MAX_RANGE_GROUPS]!.start };
  }
  const members: Member[] = [];
  for (const group of groups) {
    const bad = { ok: false as const, offset: group.start };
    if (group.text === '') return bad;
    const m = /^(.+?)(?:\s*-\s*(\d+))?$/.exec(group.text);
    if (!m) return bad;
    const start = parseInterface(m[1]!, model);
    if (!start || start.subinterface !== undefined) return bad;
    const prefix = start.numbers.slice(0, -1);
    const first = start.numbers[start.numbers.length - 1]!;
    let end = first;
    if (m[2] !== undefined) {
      const endBad = { ok: false as const, offset: group.start + group.text.lastIndexOf(m[2]) };
      end = Number(m[2]);
      if (end < first) return endBad;
      if (!parseInterface(`${start.type}${[...prefix, end].join('/')}`, model)) return endBad;
    }
    for (let n = first; n <= end; n++) members.push({ type: start.type, prefix, last: n });
  }

  const sorted = members
    .sort(compareMembers)
    .filter((m, i, all) => i === 0 || compareMembers(m, all[i - 1]!) !== 0);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    const a = sorted[i]!;
    while (
      j + 1 < sorted.length &&
      sorted[j + 1]!.type === a.type &&
      sorted[j + 1]!.prefix.join('/') === a.prefix.join('/') &&
      sorted[j + 1]!.last === sorted[j]!.last + 1
    ) {
      j++;
    }
    parts.push(j > i ? `${memberName(a)} - ${sorted[j]!.last}` : memberName(a));
    i = j + 1;
  }
  return { ok: true, value: parts.join(' , '), members: sorted.map(memberName) };
}

/** Canonical `interface range` text, or undefined when the list is not valid on this model. */
export function parseInterfaceRange(text: string, model?: DeviceModel): string | undefined {
  const r = parseInterfaceRangeDetailed(text, model);
  return r.ok ? r.value : undefined;
}

/** Member interfaces of a range, e.g. `FastEthernet0/1 - 2` → FastEthernet0/1, FastEthernet0/2. */
export function interfaceRangeMembers(text: string, model?: DeviceModel): string[] | undefined {
  const r = parseInterfaceRangeDetailed(text, model);
  return r.ok ? r.members : undefined;
}
