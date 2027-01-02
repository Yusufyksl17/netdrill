/**
 * Value parsing for single-token arguments (spec §5.3, §5.5).
 * Each parser returns the normalised text, or the character offset of the first bad character.
 */

export type ValueResult = { ok: true; value: string } | { ok: false; offset: number };

const ok = (value: string): ValueResult => ({ ok: true, value });
const bad = (offset = 0): ValueResult => ({ ok: false, offset });

function integer(text: string, min: number, max: number): ValueResult {
  if (!/^\d+$/.test(text)) return bad(firstNonDigit(text));
  const n = Number(text);
  return n >= min && n <= max ? ok(String(n)) : bad();
}

function firstNonDigit(text: string): number {
  const i = text.search(/\D/);
  return i < 0 ? 0 : i;
}

/** Parse a dotted-quad IPv4 address into a 32-bit unsigned number. */
export function ipv4ToNumber(text: string): number | undefined {
  const parts = text.split('.');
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

export function numberToIpv4(n: number): string {
  return [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
}

function ipv4(text: string): ValueResult {
  const n = ipv4ToNumber(text);
  if (n === undefined) {
    const i = text.search(/[^\d.]/);
    return bad(i < 0 ? 0 : i);
  }
  return ok(numberToIpv4(n));
}

/** True when the 32-bit value is ones followed by zeros (a subnet mask). */
export function isContiguousMask(n: number): boolean {
  const inverted = 0xffffffff - n;
  return (inverted & (inverted + 1)) === 0;
}

/** True when the 32-bit value is zeros followed by ones (a "normal" wildcard mask). */
export function isContiguousWildcard(n: number): boolean {
  return (n & (n + 1)) === 0;
}

/**
 * VLAN list: `10`, `10,20,30`, `10-20,30`. IOS rejects spaces after commas, which shows up here
 * as a token ending in a comma; the caret points just after it (spec §5.9).
 * The text is validated as typed; the value is the sorted set re-compressed into ranges, so
 * `20,10` and `10,20`, or `10-12` and `10,11,12`, compare equal (spec §5.5).
 */
function vlanList(text: string): ValueResult {
  const items = text.split(',');
  const vlans = new Set<number>();
  let offset = 0;
  for (const item of items) {
    if (item === '') return bad(offset);
    const m = /^(\d+)(?:-(\d+))?$/.exec(item);
    if (!m) return bad(offset + Math.max(0, item.search(/[^\d-]/)));
    const a = Number(m[1]);
    const b = m[2] !== undefined ? Number(m[2]) : a;
    if (a < 1 || b > 4094 || b < a) return bad(offset);
    for (let v = a; v <= b; v++) vlans.add(v);
    offset += item.length + 1;
  }
  return ok(compressVlans([...vlans].sort((x, y) => x - y)));
}

/** `[10, 11, 12, 20]` → `10-12,20`. */
function compressVlans(sorted: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j++;
    out.push(j > i ? `${sorted[i]}-${sorted[j]}` : String(sorted[i]));
    i = j + 1;
  }
  return out.join(',');
}

function mac(text: string): ValueResult {
  return /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i.test(text) ? ok(text.toLowerCase()) : bad();
}

function ipv6(text: string): ValueResult {
  const value = compressIpv6(text);
  return value ? ok(value) : bad();
}

/**
 * One spelling per IPv6 address (RFC 5952), or undefined if it is not one: lower case, no
 * leading zeros, `::` for the longest run of zero groups. IOS stores every spelling the same.
 */
function compressIpv6(text: string): string | undefined {
  const halves = text.toLowerCase().split('::');
  if (halves.length > 2) return undefined;
  const [head, tail] = halves.map((h) => (h === '' ? [] : h.split(':')));
  const given = [...head!, ...(tail ?? [])];
  if (given.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return undefined;
  if (tail ? given.length > 7 : given.length !== 8) return undefined;
  const zeros = Array<string>(8 - given.length).fill('0');
  const groups = [...head!, ...zeros, ...(tail ?? [])].map((g) => parseInt(g, 16).toString(16));
  let start = 0;
  let length = 0;
  for (let i = 0; i < 8; i++) {
    let n = 0;
    while (groups[i + n] === '0') n++;
    if (n > length) [start, length] = [i, n];
  }
  if (length < 2) return groups.join(':');
  return `${groups.slice(0, start).join(':')}::${groups.slice(start + length).join(':')}`;
}

function ipv6Prefix(text: string): ValueResult {
  const m = /^(.+)\/(\d{1,3})$/.exec(text);
  const address = m && Number(m[2]) <= 128 ? compressIpv6(m[1]!) : undefined;
  return address ? ok(`${address}/${Number(m![2])}`) : bad();
}

function ipv4Prefix(text: string): ValueResult {
  const m = /^(.+)\/(\d{1,2})$/.exec(text);
  if (!m || Number(m[2]) > 32) return bad();
  const ip = ipv4(m[1]!);
  return ip.ok ? ok(`${ip.value}/${Number(m[2])}`) : ip;
}

/** OSPF area ID: decimal or dotted-decimal; both forms normalise to decimal (`0.0.0.0` → `0`). */
function area(text: string): ValueResult {
  if (!text.includes('.')) return integer(text, 0, 4294967295);
  const ip = ipv4(text);
  return ip.ok ? ok(String(ipv4ToNumber(ip.value))) : ip;
}

/** Subnet mask: ones followed by zeros. IOS refuses other masks on `ip address` and `ip route`. */
function mask(text: string): ValueResult {
  const ip = ipv4(text);
  if (!ip.ok) return ip;
  return isContiguousMask(ipv4ToNumber(ip.value)!) ? ip : bad();
}

/** Single-token value parsers by argument type. */
export const VALUE_PARSERS: Record<string, (text: string) => ValueResult> = {
  number: (t) => integer(t, 0, 4294967295),
  'vlan-id': (t) => integer(t, 1, 4094),
  'vlan-list': vlanList,
  'as-number': (t) => integer(t, 1, 65535),
  'process-id': (t) => integer(t, 1, 65535),
  area,
  ipv4,
  mask,
  wildcard: ipv4,
  'ipv4-prefix': ipv4Prefix,
  ipv6,
  'ipv6-prefix': ipv6Prefix,
  mac,
  word: ok,
  password: ok,
};
