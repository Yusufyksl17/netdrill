import { interfaceRangeMembers } from '../engine/interfaces';
import type { SessionLine } from '../engine/normalize';
import type { LinePart } from '../engine/resolve';
import type { IosMode } from '../engine/types';
import { ipv4ToNumber, numberToIpv4 } from '../engine/values';
import {
  defaultSwitchport,
  defaultVlanName,
  isSwitch,
  type DeviceState,
  type InterfaceState,
  type OspfProcess,
} from './state';

/**
 * Command handlers (spec §5.7): each accepted line changes the device state the way IOS would.
 * A handler may also refuse a line the parser accepted (IOS checks some things only against the
 * running configuration, e.g. overlapping subnets), or print a message (`% Access VLAN does not
 * exist. Creating vlan 30`). Lines NetDrill does not track (banners, passwords, STP…) change
 * nothing here. Link and OSPF neighbor messages come from `lab.ts`, which sees every device.
 */

export interface ApplyResult {
  /** IOS output printed after the line. */
  messages: string[];
  /** The line was refused: the state is unchanged and this is the IOS message. */
  error?: string;
}

const OK: ApplyResult = { messages: [] };

/** Range `allowed` list: every VLAN 1–4094. */
const ALL_VLANS = Array.from({ length: 4094 }, (_, i) => i + 1);

/** VLAN numbers of a canonical VLAN list (`10-12,20`). */
export function vlanListValues(text: string): number[] {
  const out: number[] = [];
  for (const item of text.split(',')) {
    const [a, b] = item.split('-').map(Number) as [number, number | undefined];
    for (let v = a; v <= (b ?? a); v++) out.push(v);
  }
  return out;
}

export function maskToPrefix(mask: string): number {
  const n = ipv4ToNumber(mask) ?? 0;
  let bits = 0;
  for (let i = 31; i >= 0; i--) if (Math.floor(n / 2 ** i) % 2 === 1) bits++;
  return bits;
}

export function networkOf(address: string, mask: string): string {
  const a = ipv4ToNumber(address) ?? 0;
  const m = ipv4ToNumber(mask) ?? 0;
  return numberToIpv4(Number(BigInt(a) & BigInt(m) & 0xffffffffn));
}

function broadcastOf(address: string, mask: string): string {
  const a = BigInt(ipv4ToNumber(address) ?? 0);
  const m = BigInt(ipv4ToNumber(mask) ?? 0);
  return numberToIpv4(Number((a & m) | (~m & 0xffffffffn)));
}

/** True when the two subnets share any address. */
function overlaps(a: { address: string; mask: string }, b: { address: string; mask: string }) {
  const shorter = maskToPrefix(a.mask) <= maskToPrefix(b.mask) ? a.mask : b.mask;
  return networkOf(a.address, shorter) === networkOf(b.address, shorter);
}

/** The interfaces a line in this mode applies to. */
function targets(mode: IosMode, context: string | undefined, state: DeviceState): string[] {
  if (!context) return [];
  if (mode === 'config-if-range') return interfaceRangeMembers(context, state.model) ?? [];
  return [context];
}

function ensureInterface(state: DeviceState, name: string): InterfaceState {
  let intf = state.interfaces[name];
  if (!intf) {
    // Logical interfaces and subinterfaces come into being when they are first named.
    intf = { shutdown: name === 'Vlan1', ipv4: [] };
    state.interfaces[name] = intf;
  }
  return intf;
}

function ospfProcess(state: DeviceState, id: number): OspfProcess {
  state.ospf[id] ??= { networks: [], passive: [], passiveDefault: false, notPassive: [] };
  return state.ospf[id];
}

/** Keywords and values after an optional leading `no`. */
function wordsOf(parts: LinePart[], negated: boolean): LinePart[] {
  return negated ? parts.slice(1) : parts;
}

function applyGlobal(state: DeviceState, w: LinePart[], no: boolean): ApplyResult {
  const t = w.map((p) => p.text);
  const k = t.join(' ');
  if (t[0] === 'hostname') {
    state.hostname = no ? (isSwitch(state.model) ? 'Switch' : 'Router') : t[1]!;
    return OK;
  }
  if (t[0] === 'interface' && t[1] !== 'range') {
    ensureInterface(state, t[1]!);
    return OK;
  }
  if (t[0] === 'vlan') {
    const ids = vlanListValues(t[1]!);
    if (no) {
      if (ids.includes(1)) return { messages: [], error: '%Default VLAN 1 may not be deleted.' };
      for (const id of ids) delete state.vlans[id];
    } else {
      for (const id of ids) state.vlans[id] ??= { name: defaultVlanName(id) };
    }
    return OK;
  }
  if (k === 'ip routing') {
    state.ipRouting = !no;
    return OK;
  }
  if (t[0] === 'ip' && t[1] === 'default-gateway') {
    state.defaultGateway = no ? undefined : t[2];
    return OK;
  }
  if (t[0] === 'ip' && t[1] === 'route') return applyStaticRoute(state, w, no);
  if (t[0] === 'router' && t[1] === 'ospf') {
    const id = Number(t[2]);
    if (no) delete state.ospf[id];
    else ospfProcess(state, id);
    return OK;
  }
  return OK;
}

function applyStaticRoute(state: DeviceState, w: LinePart[], no: boolean): ApplyResult {
  const prefix = w[2]!.text;
  const mask = w[3]!.text;
  if (networkOf(prefix, mask) !== prefix) {
    return { messages: [], error: '%Inconsistent address and mask' };
  }
  const route: DeviceState['staticRoutes'][number] = { prefix, mask };
  for (const p of w.slice(4)) {
    if (p.type === 'interface') route.exitIf = p.text;
    else if (p.type === 'ipv4') route.nextHop = p.text;
    else if (p.type === 'number') route.ad = Number(p.text);
  }
  const same = (r: typeof route) =>
    r.prefix === route.prefix &&
    r.mask === route.mask &&
    r.nextHop === route.nextHop &&
    r.exitIf === route.exitIf;
  state.staticRoutes = state.staticRoutes.filter((r) => !same(r));
  if (!no) state.staticRoutes.push(route);
  return OK;
}

function applyInterface(
  state: DeviceState,
  name: string,
  w: LinePart[],
  no: boolean,
  messages: string[],
): string | undefined {
  const intf = ensureInterface(state, name);
  const t = w.map((p) => p.text);
  const k = t.join(' ');
  const sw = intf.switchport;
  switch (t[0]) {
    case 'shutdown':
      intf.shutdown = !no;
      return;
    case 'description':
      intf.description = no ? undefined : t.slice(1).join(' ');
      return;
    case 'ip':
      if (t[1] === 'address') return applyIpAddress(state, name, intf, t, no);
      if (t[1] === 'ospf') return applyIpOspf(state, intf, t, no);
      return;
    case 'encapsulation':
      return applyEncapsulation(state, name, intf, t);
    case 'channel-group':
      if (no) delete intf.channelGroup;
      else intf.channelGroup = { id: Number(t[1]), mode: t[3] as 'on' };
      return;
    case 'switchport':
      break;
    default:
      return;
  }

  // switchport …
  if (t.length === 1) {
    // `switchport` / `no switchport` on a 3560/3650: Layer 2 port or routed port.
    if (no) {
      intf.switchport = { ...(sw ?? defaultSwitchport(state.model)), enabled: false };
    } else {
      intf.switchport = { ...(sw ?? defaultSwitchport(state.model)), enabled: true };
      intf.ipv4 = [];
    }
    return;
  }
  if (!sw) return;
  if (k.startsWith('switchport mode')) {
    sw.mode = no ? 'dynamic auto' : (t.slice(2).join(' ') as typeof sw.mode);
    return;
  }
  if (k.startsWith('switchport access vlan')) {
    if (no) {
      sw.accessVlan = 1;
      return;
    }
    const vlan = Number(t[3]);
    if (!state.vlans[vlan]) {
      state.vlans[vlan] = { name: defaultVlanName(vlan) };
      messages.push(`% Access VLAN does not exist. Creating vlan ${vlan}`);
    }
    sw.accessVlan = vlan;
    return;
  }
  if (k.startsWith('switchport voice vlan')) {
    sw.voiceVlan = no ? undefined : Number(t[3]);
    return;
  }
  if (k.startsWith('switchport trunk encapsulation')) {
    sw.trunk.encapsulation = no ? 'negotiate' : (t[3] as 'dot1q');
    return;
  }
  if (k.startsWith('switchport trunk native vlan')) {
    sw.trunk.nativeVlan = no ? 1 : Number(t[4]);
    return;
  }
  if (k.startsWith('switchport trunk allowed vlan')) {
    sw.trunk.allowed = allowedAfter(sw.trunk.allowed, t.slice(4), no);
    return;
  }
  if (k === 'switchport nonegotiate') {
    sw.trunk.nonegotiate = !no;
    return;
  }
  return;
}

function allowedAfter(current: 'all' | number[], args: string[], no: boolean): 'all' | number[] {
  if (no || args[0] === 'all') return 'all';
  if (args[0] === 'none') return [];
  const now = current === 'all' ? ALL_VLANS : current;
  const list = (text: string) => new Set(vlanListValues(text));
  let next: number[];
  switch (args[0]) {
    case 'add': {
      const add = list(args[1]!);
      next = [...new Set([...now, ...add])];
      break;
    }
    case 'remove': {
      const remove = list(args[1]!);
      next = now.filter((v) => !remove.has(v));
      break;
    }
    case 'except': {
      const except = list(args[1]!);
      next = ALL_VLANS.filter((v) => !except.has(v));
      break;
    }
    default:
      next = [...list(args[0]!)];
  }
  next.sort((a, b) => a - b);
  return next.length === 4094 ? 'all' : next;
}

function applyIpAddress(
  state: DeviceState,
  name: string,
  intf: InterfaceState,
  t: string[],
  no: boolean,
): string | undefined {
  if (no) {
    intf.ipv4 = [];
    return;
  }
  if (intf.switchport?.enabled && !name.startsWith('Vlan')) {
    // A Layer 2 switch port has no IP address; a 3560/3650 needs `no switchport` first.
    // Packet Tracer prints the same parser error on the 2960, 3560 and 3650 (V-307).
    return "% Invalid input detected at '^' marker.";
  }
  const address = t[2]!;
  const mask = t[3]!;
  const prefix = maskToPrefix(mask);
  if (
    prefix < 31 &&
    (address === networkOf(address, mask) || address === broadcastOf(address, mask))
  ) {
    return `Bad mask /${prefix} for address ${address}`;
  }
  // The overlap check runs only on an enabled interface: on a shut one the address is
  // accepted silently (Packet Tracer, V-308).
  for (const [other, o] of intf.shutdown ? [] : Object.entries(state.interfaces)) {
    if (other === name) continue;
    if (o.ipv4.some((ip) => overlaps(ip, { address, mask }))) {
      return `% ${networkOf(address, mask)} overlaps with ${other}`;
    }
  }
  intf.ipv4 = [{ address, mask }];
  return;
}

function applyIpOspf(
  state: DeviceState,
  intf: InterfaceState,
  t: string[],
  no: boolean,
): string | undefined {
  intf.ospf ??= {};
  const o = intf.ospf;
  const value = t[3] !== undefined ? Number(t[3]) : undefined;
  switch (t[2]) {
    case 'cost':
      o.cost = no ? undefined : value;
      return;
    case 'priority':
      o.priority = no ? undefined : value;
      return;
    case 'network':
      o.networkType = no ? undefined : (t[3] as 'broadcast');
      return;
    case 'hello-interval':
      o.hello = no ? undefined : value;
      return;
    case 'dead-interval':
      o.dead = no ? undefined : value;
      return;
    default: {
      // ip ospf <process> area <area>: IOS starts the process when it does not exist yet.
      if (no) {
        delete o.process;
        delete o.area;
        return;
      }
      o.process = Number(t[2]);
      o.area = Number(t[4]);
      ospfProcess(state, o.process);
      return;
    }
  }
}

function applyEncapsulation(
  state: DeviceState,
  name: string,
  intf: InterfaceState,
  t: string[],
): string | undefined {
  const vlan = Number(t[2]);
  const parent = name.split('.')[0]!;
  for (const [other, o] of Object.entries(state.interfaces)) {
    if (other === name || other.split('.')[0] !== parent || o.dot1q?.vlan !== vlan) continue;
    return (
      `% Configuration of multiple subinterfaces of the same main interface with the same VID (${vlan}) is not permitted.\n` +
      `This VID is already configured on ${other}.`
    );
  }
  intf.dot1q = { vlan, native: t[3] === 'native' };
  return;
}

function applyOspfRouter(state: DeviceState, id: number, w: LinePart[], no: boolean) {
  const p = ospfProcess(state, id);
  const t = w.map((x) => x.text);
  switch (t[0]) {
    case 'router-id':
      p.routerId = no ? undefined : t[1];
      return;
    case 'network': {
      const net = { addr: t[1]!, wildcard: t[2]!, area: Number(t[4]) };
      const same = (n: typeof net) => n.addr === net.addr && n.wildcard === net.wildcard;
      p.networks = p.networks.filter((n) => !same(n));
      if (!no) p.networks.push(net);
      return;
    }
    case 'passive-interface': {
      if (t[1] === 'default') {
        p.passiveDefault = !no;
        p.passive = [];
        p.notPassive = [];
        return;
      }
      const name = t[1]!;
      const without = (list: string[]) => list.filter((n) => n !== name);
      if (p.passiveDefault) {
        p.notPassive = no ? [...without(p.notPassive), name] : without(p.notPassive);
      } else {
        p.passive = no ? without(p.passive) : [...without(p.passive), name];
      }
      return;
    }
    case 'auto-cost':
      p.refBwMbps = no ? undefined : Number(t[2]);
      return;
    case 'default-information':
      p.defaultInfoOriginate = !no;
      return;
    case 'maximum-paths':
      p.maximumPaths = no ? undefined : Number(t[1]);
      return;
  }
}

/** Apply one accepted line to the device. The state is changed in place. */
export function applyLine(state: DeviceState, line: SessionLine): ApplyResult {
  const parsed = line.parsed;
  if (!parsed || line.error || line.navigation) return OK;
  const mode = line.viaGlobal ? 'global' : line.before.mode;
  const no = parsed.negated;
  const w = wordsOf(parsed.parts, no);
  const before = structuredClone(state);
  const restore = (error: string): ApplyResult => {
    Object.assign(state, before);
    return { messages: [], error };
  };

  switch (mode) {
    case 'global':
      return applyGlobal(state, w, no);
    case 'config-vlan':
      if (w[0]?.text === 'name' && line.before.context) {
        for (const id of vlanListValues(line.before.context)) {
          const vlan = (state.vlans[id] ??= { name: defaultVlanName(id) });
          vlan.name = no ? defaultVlanName(id) : w[1]!.text;
        }
      }
      return OK;
    case 'config-if':
    case 'config-if-range':
    case 'config-subif': {
      const messages: string[] = [];
      for (const name of targets(mode, line.before.context, state)) {
        const error = applyInterface(state, name, w, no, messages);
        if (error) return restore(error);
      }
      return { messages };
    }
    case 'config-router-ospf':
      if (line.before.context) applyOspfRouter(state, Number(line.before.context), w, no);
      return OK;
    default:
      return OK;
  }
}
