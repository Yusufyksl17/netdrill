import { createRng, type Rng } from '../content/prng';

/**
 * Subnetting drills (Phase 9, D-P9-02): generated IPv4 questions with the worked "block size"
 * method as the explanation. Pure computation, so no IOS syntax is involved. Pure: no React.
 */

export type SubnetKind =
  | 'network'
  | 'broadcast'
  | 'first-host'
  | 'last-host'
  | 'hosts'
  | 'mask'
  | 'prefix'
  | 'wildcard'
  | 'fit-hosts'
  | 'same-subnet';

export type SubnetLevel = 'easy' | 'medium' | 'hard';

export interface SubnetQuestion {
  kind: SubnetKind;
  /** The question, `code` spans allowed. */
  prompt: string;
  /** What the answer looks like, shown as the input placeholder. */
  placeholder: string;
  /** The right answer, normalised (see `normaliseAnswer`). */
  answer: string;
  /** For yes/no questions: the two choices. */
  choices?: string[];
  /** The worked method, one short line per step. */
  steps: string[];
}

/** Prefix ranges per level: where the subnet boundary falls (4th, 3rd, 2nd octet). */
export const LEVEL_PREFIXES: Record<SubnetLevel, [number, number]> = {
  easy: [24, 30],
  medium: [16, 23],
  hard: [8, 15],
};

export const LEVEL_LABEL: Record<SubnetLevel, string> = {
  easy: '/24 – /30',
  medium: '/16 – /23',
  hard: '/8 – /15',
};

const KINDS: SubnetKind[] = [
  'network',
  'broadcast',
  'first-host',
  'last-host',
  'hosts',
  'mask',
  'prefix',
  'wildcard',
  'fit-hosts',
  'same-subnet',
];

// ---------- IPv4 helpers ----------

export function ipToInt(ip: string): number | undefined {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return undefined;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return undefined;
    const v = Number(p);
    if (v > 255) return undefined;
    n = n * 256 + v;
  }
  return n;
}

export function intToIp(n: number): string {
  return [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
}

export function prefixToMaskInt(prefix: number): number {
  return prefix === 0 ? 0 : (2 ** 32 - 2 ** (32 - prefix)) >>> 0;
}

export function prefixToMask(prefix: number): string {
  return intToIp(prefixToMaskInt(prefix));
}

export function wildcardOf(prefix: number): string {
  return intToIp(2 ** (32 - prefix) - 1);
}

/** Usable hosts in a subnet (spec: /31 and /32 are left out of the drills). */
export function usableHosts(prefix: number): number {
  return 2 ** (32 - prefix) - 2;
}

export function networkOf(ip: number, prefix: number): number {
  const size = 2 ** (32 - prefix);
  return Math.floor(ip / size) * size;
}

export function broadcastOf(ip: number, prefix: number): number {
  return networkOf(ip, prefix) + 2 ** (32 - prefix) - 1;
}

/** The smallest subnet (longest prefix) with at least `hosts` usable addresses. */
export function prefixForHosts(hosts: number): number {
  let bits = 2;
  while (2 ** bits - 2 < hosts) bits++;
  return 32 - bits;
}

const ORDINAL = ['1st', '2nd', '3rd', '4th'];
const BIT_VALUES = [128, 64, 32, 16, 8, 4, 2, 1];

/** The octet the boundary falls in (0-based), its mask value and the block size. */
export function interesting(prefix: number): { octet: number; maskValue: number; block: number } {
  const octet = prefix === 32 ? 3 : Math.floor(prefix / 8) - (prefix % 8 === 0 ? 1 : 0);
  const maskValue = Math.floor(prefixToMaskInt(prefix) / 2 ** (8 * (3 - octet))) % 256;
  return { octet, maskValue, block: 256 - maskValue };
}

function octets(n: number): number[] {
  return intToIp(n).split('.').map(Number);
}

/** The block-size method for one address, as short steps. */
function rangeSteps(ip: number, prefix: number): string[] {
  const net = `Network \`${intToIp(networkOf(ip, prefix))}\`, broadcast \`${intToIp(broadcastOf(ip, prefix))}\`.`;
  if (prefix % 8 === 0) {
    const n = prefix / 8;
    return [
      `/${prefix} → mask \`${prefixToMask(prefix)}\`.`,
      `/${prefix} ends on an octet boundary: the first ${n} octet${n === 1 ? ' is' : 's are'} the network, the rest are hosts (0 to 255).`,
      net,
    ];
  }
  const { octet, maskValue, block } = interesting(prefix);
  const value = octets(ip)[octet]!;
  const start = Math.floor(value / block) * block;
  return [
    `/${prefix} → mask \`${prefixToMask(prefix)}\`.`,
    `The ${ORDINAL[octet]} octet is the interesting one: block size 256 − ${maskValue} = ${block}.`,
    `${value} falls in the block ${start}–${start + block - 1}.`,
    net,
  ];
}

/** How a prefix becomes a mask: full octets of 255, then the bits in the next octet. */
function maskSteps(prefix: number): string[] {
  const full = Math.floor(prefix / 8);
  const rest = prefix % 8;
  const lines = [
    `${prefix} = ${full} × 8${rest ? ` + ${rest}` : ''}: ${full} octet${full === 1 ? '' : 's'} of 255.`,
  ];
  if (rest) {
    const value = 256 - 2 ** (8 - rest);
    lines.push(
      rest === 1
        ? '1 bit in the next octet = 128.'
        : `${rest} bits in the next octet: ${BIT_VALUES.slice(0, rest).join(' + ')} = ${value}.`,
    );
  }
  return lines;
}

// ---------- Answers ----------

/** Lower case, no spaces, no leading slash, so `/26`, `26` and ` 26 ` all match. */
export function normaliseAnswer(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\s,]+/g, '')
    .replace(/^\//, '');
}

export function isRight(q: SubnetQuestion, typed: string): boolean {
  const t = normaliseAnswer(typed);
  if (ipToInt(q.answer) !== undefined) {
    const n = ipToInt(t);
    return n !== undefined && intToIp(n) === q.answer;
  }
  return t === normaliseAnswer(q.answer);
}

/** A typed answer that has the right shape (so Check can be enabled). */
export function looksComplete(q: SubnetQuestion, typed: string): boolean {
  const t = normaliseAnswer(typed);
  if (q.choices) return q.choices.map(normaliseAnswer).includes(t);
  if (ipToInt(q.answer) !== undefined) return ipToInt(t) !== undefined;
  return /^\d+$/.test(t);
}

// ---------- Generation ----------

/** A random host address (not the network or broadcast) in a private range. */
function randomHost(rng: Rng, prefix: number): number {
  // The block must hold the whole subnet: 10/8 for any prefix, 172.16/12 from /12, 192.168/16 from /16.
  const ranges: [string, number][] = [['10.0.0.0', 8]];
  if (prefix >= 12) ranges.push(['172.16.0.0', 12]);
  if (prefix >= 16) ranges.push(['192.168.0.0', 16]);
  const [base, len] = rng.pick(ranges);
  for (;;) {
    const ip = ipToInt(base)! + rng.int(0, 2 ** (32 - len) - 1);
    if (ip !== networkOf(ip, prefix) && ip !== broadcastOf(ip, prefix)) return ip;
  }
}

export function makeQuestion(kind: SubnetKind, level: SubnetLevel, rng: Rng): SubnetQuestion {
  const [lo, hi] = LEVEL_PREFIXES[level];
  const prefix = rng.int(lo, hi);
  const ip = randomHost(rng, prefix);
  const cidr = `\`${intToIp(ip)}/${prefix}\``;
  const net = networkOf(ip, prefix);
  const bc = broadcastOf(ip, prefix);
  const ipPh = 'e.g. 10.1.2.0';
  switch (kind) {
    case 'network':
      return {
        kind,
        prompt: `What is the network address of ${cidr}?`,
        placeholder: ipPh,
        answer: intToIp(net),
        steps: rangeSteps(ip, prefix),
      };
    case 'broadcast':
      return {
        kind,
        prompt: `What is the broadcast address of ${cidr}?`,
        placeholder: ipPh,
        answer: intToIp(bc),
        steps: rangeSteps(ip, prefix),
      };
    case 'first-host':
      return {
        kind,
        prompt: `What is the first usable host address in the subnet of ${cidr}?`,
        placeholder: ipPh,
        answer: intToIp(net + 1),
        steps: [...rangeSteps(ip, prefix), `First host = network + 1 = \`${intToIp(net + 1)}\`.`],
      };
    case 'last-host':
      return {
        kind,
        prompt: `What is the last usable host address in the subnet of ${cidr}?`,
        placeholder: ipPh,
        answer: intToIp(bc - 1),
        steps: [...rangeSteps(ip, prefix), `Last host = broadcast − 1 = \`${intToIp(bc - 1)}\`.`],
      };
    case 'hosts': {
      const bits = 32 - prefix;
      return {
        kind,
        prompt: `How many usable host addresses does a \`/${prefix}\` subnet have?`,
        placeholder: 'a number',
        answer: String(usableHosts(prefix)),
        steps: [
          `Host bits = 32 − ${prefix} = ${bits}.`,
          `2^${bits} − 2 = ${(2 ** bits).toLocaleString('en-US')} − 2 = ${usableHosts(prefix).toLocaleString('en-US')} (minus network and broadcast).`,
        ],
      };
    }
    case 'mask':
      return {
        kind,
        prompt: `Write \`/${prefix}\` as a dotted subnet mask.`,
        placeholder: 'e.g. 255.255.255.0',
        answer: prefixToMask(prefix),
        steps: [...maskSteps(prefix), `Mask \`${prefixToMask(prefix)}\`.`],
      };
    case 'prefix':
      return {
        kind,
        prompt: `Write the mask \`${prefixToMask(prefix)}\` as a prefix length.`,
        placeholder: 'e.g. /24',
        answer: String(prefix),
        steps: [
          'Count the 1 bits: 255 = 8 bits; 128, 192, 224, 240, 248, 252, 254 = 1 to 7 bits.',
          ...maskSteps(prefix),
          `So the prefix is /${prefix}.`,
        ],
      };
    case 'wildcard':
      return {
        kind,
        prompt: `What is the wildcard mask for \`/${prefix}\` (as used in ACLs and OSPF \`network\`)?`,
        placeholder: 'e.g. 0.0.0.255',
        answer: wildcardOf(prefix),
        steps: [
          `/${prefix} → mask \`${prefixToMask(prefix)}\`.`,
          `Wildcard = 255.255.255.255 − mask = \`${wildcardOf(prefix)}\`.`,
        ],
      };
    case 'fit-hosts': {
      // A host count whose answer is a prefix inside this level's range.
      const want = rng.int(lo, Math.min(hi, 30));
      const hosts = rng.int(want === 30 ? 1 : usableHosts(want + 1) + 1, usableHosts(want));
      const p = prefixForHosts(hosts);
      const bits = 32 - p;
      return {
        kind,
        prompt: `A subnet needs ${hosts.toLocaleString('en-US')} hosts. What is the longest prefix (smallest subnet) that fits?`,
        placeholder: 'e.g. /26',
        answer: String(p),
        steps: [
          `${hosts.toLocaleString('en-US')} hosts + network + broadcast = ${(hosts + 2).toLocaleString('en-US')} addresses.`,
          `The smallest power of 2 that fits is 2^${bits} = ${(2 ** bits).toLocaleString('en-US')}.`,
          `${bits} host bits → 32 − ${bits} = /${p}.`,
        ],
      };
    }
    case 'same-subnet': {
      const same = rng.next() < 0.5;
      const size = 2 ** (32 - prefix);
      let other: number;
      if (same) {
        do other = net + rng.int(1, size - 2);
        while (other === ip);
      } else {
        const neighbour = rng.next() < 0.5 && net >= size ? net - size : bc + 1;
        other = neighbour + rng.int(1, size - 2);
      }
      const otherNet = networkOf(other, prefix);
      return {
        kind,
        prompt: `Are \`${intToIp(ip)}\` and \`${intToIp(other)}\` in the same \`/${prefix}\` subnet?`,
        placeholder: 'yes or no',
        answer: same ? 'yes' : 'no',
        choices: ['yes', 'no'],
        steps: [
          ...rangeSteps(ip, prefix).slice(0, 2),
          `\`${intToIp(ip)}\` → network \`${intToIp(net)}\`; \`${intToIp(other)}\` → network \`${intToIp(otherNet)}\`.`,
          same ? 'Same network: yes.' : 'Different networks: no.',
        ],
      };
    }
  }
}

/** A round of drill questions: the kinds take turns, so a round practises every skill. */
export function makeRound(level: SubnetLevel, count: number, seed: number): SubnetQuestion[] {
  const rng = createRng(seed);
  const kinds = [...KINDS];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!];
  }
  return Array.from({ length: count }, (_, i) =>
    makeQuestion(kinds[i % kinds.length]!, level, rng),
  );
}
