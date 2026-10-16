import { ipv4ToNumber, numberToIpv4 } from '../engine/values';
import { createRng, variantSeed, type Rng } from './prng';
import type { ParamSpec } from './schema';

/**
 * Parameterised templates (spec §4.5): pick values for a question's params from a seed and put
 * them into its `{name}` placeholders.
 */

export type ParamValues = Record<string, string>;

export interface ParamTemplate {
  params?: Record<string, ParamSpec>;
  paramConstraints?: { distinct?: string[][] };
}

/** VLANs 1002–1005 are reserved and can never be generated (spec §4.5). */
export const RESERVED_VLANS = [1002, 1003, 1004, 1005];

const MAX_TRIES = 500;

/** `{name}` placeholders; `{{1}}` blanks and `{a|b}` patterns do not match. */
const PLACEHOLDER = /(?<!\{)\{([a-zA-Z][a-zA-Z0-9_]*)\}(?!\})/g;

function intIn(rng: Rng, min: number, max: number, exclude: number[], name: string): number {
  if (min > max) throw new Error(`param "${name}": min ${min} is greater than max ${max}`);
  for (let i = 0; i < MAX_TRIES; i++) {
    const n = rng.int(min, max);
    if (!exclude.includes(n)) return n;
  }
  throw new Error(`param "${name}": no allowed value between ${min} and ${max}`);
}

const POOLS = {
  '10.0.0.0/8': [10 << 24, 8],
  '172.16.0.0/12': [((172 << 24) | (16 << 16)) >>> 0, 12],
  '192.168.0.0/16': [((192 << 24) | (168 << 16)) >>> 0, 16],
} as const;

function maskOf(prefix: number): number {
  return prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
}

function subnet(rng: Rng, prefix: number, pool: keyof typeof POOLS): string {
  const [base, poolPrefix] = POOLS[pool];
  if (prefix < poolPrefix) throw new Error(`prefix /${prefix} does not fit in pool ${pool}`);
  const count = 2 ** (prefix - poolPrefix);
  const index = rng.int(0, count - 1);
  const network = (base + index * 2 ** (32 - prefix)) >>> 0;
  return `${numberToIpv4(network)}/${prefix}`;
}

/** Value of a `derived` param from a subnet written as `a.b.c.d/p`. */
export function derive(
  cidr: string,
  expr: Extract<ParamSpec, { kind: 'derived' }>['expr'],
): string {
  const [addr, len] = cidr.split('/');
  const ip = ipv4ToNumber(addr ?? '');
  const prefix = Number(len);
  if (ip === undefined || !Number.isInteger(prefix)) throw new Error(`not a subnet: "${cidr}"`);
  const mask = maskOf(prefix);
  const network = (ip & mask) >>> 0;
  const broadcast = (network | ~mask) >>> 0;
  switch (expr) {
    case 'network':
      return numberToIpv4(network);
    case 'firstHost':
      return numberToIpv4(network + 1);
    case 'lastHost':
      return numberToIpv4(broadcast - 1);
    case 'broadcast':
      return numberToIpv4(broadcast);
    case 'mask':
      return numberToIpv4(mask);
    case 'wildcard':
      return numberToIpv4(~mask >>> 0);
    case 'prefix':
      return String(prefix);
  }
}

function generateOnce(params: Record<string, ParamSpec>, rng: Rng): ParamValues {
  const values: ParamValues = {};
  for (const [name, spec] of Object.entries(params)) {
    switch (spec.kind) {
      case 'int':
        values[name] = String(intIn(rng, spec.min, spec.max, spec.exclude ?? [], name));
        break;
      case 'vlanId':
        values[name] = String(
          intIn(
            rng,
            spec.min ?? 2,
            spec.max ?? 1001,
            [...RESERVED_VLANS, ...(spec.exclude ?? [])],
            name,
          ),
        );
        break;
      case 'choice':
        values[name] = rng.pick(spec.values);
        break;
      case 'ipv4Subnet':
        values[name] = subnet(rng, spec.prefix, spec.pool ?? '192.168.0.0/16');
        break;
      case 'derived':
        break;
    }
  }
  for (const [name, spec] of Object.entries(params)) {
    if (spec.kind !== 'derived') continue;
    const source = params[spec.of];
    if (source?.kind !== 'ipv4Subnet') {
      throw new Error(`param "${name}": "of" must name an ipv4Subnet param, got "${spec.of}"`);
    }
    values[name] = derive(values[spec.of]!, spec.expr);
  }
  return values;
}

function distinctOk(values: ParamValues, groups: string[][]): boolean {
  return groups.every((group) => new Set(group.map((n) => values[n])).size === group.length);
}

/** Pick values for every param. Deterministic for a given seed. */
export function generateParams(template: ParamTemplate, seed: number): ParamValues {
  const params = template.params ?? {};
  const groups = template.paramConstraints?.distinct ?? [];
  for (const group of groups) {
    for (const name of group) {
      if (!(name in params)) throw new Error(`distinct names unknown param "${name}"`);
    }
  }
  const rng = createRng(seed);
  for (let i = 0; i < MAX_TRIES; i++) {
    const values = generateOnce(params, rng);
    if (distinctOk(values, groups)) return values;
  }
  throw new Error('could not satisfy the distinct constraints');
}

/** Placeholder names used in a string. */
export function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => m[1]!);
}

export function fill(text: string, values: ParamValues): string {
  return text.replace(PLACEHOLDER, (whole, name: string) => values[name] ?? whole);
}

/** Keys that are never substituted (identity and the param definitions themselves). */
const KEEP = new Set(['id', 'topicId', 'atoms', 'params', 'paramConstraints', 'misconceptions']);

/** Deep copy of `value` with every `{name}` placeholder filled. */
export function substitute<T>(value: T, values: ParamValues): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return fill(v, values);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        Object.entries(v).map(([k, child]) => [k, KEEP.has(k) ? child : walk(child)]),
      );
    }
    return v;
  };
  return walk(value) as T;
}

export interface Variant<T> {
  seed: number;
  values: ParamValues;
  question: T;
}

/** The concrete question shown for one attempt (spec §4.5). */
export function makeVariant<T extends ParamTemplate & { id: string }>(
  question: T,
  attempt: number,
): Variant<T> {
  const seed = variantSeed(question.id, attempt);
  const values = generateParams(question, seed);
  return { seed, values, question: substitute(question, values) };
}
