import { ipv4ToNumber, numberToIpv4 } from '../engine/values';
import { maskToPrefix, networkOf } from './apply';
import {
  interfaceStatus,
  ospfInterfaces,
  ospfNeighbors,
  type Devices,
  type LabLink,
} from './derive';
import type { DeviceState } from './state';

/**
 * The routing table (`show ip route`): connected and local routes, static routes and
 * single-area OSPF, the best administrative distance winning. Enough for CCNA labs; no
 * redistribution, no inter-area routes.
 */

export interface RoutePath {
  nextHop?: string;
  intf?: string;
}

export interface Route {
  code: 'C' | 'L' | 'S' | 'O' | 'O E2';
  prefix: string;
  mask: string;
  ad: number;
  metric: number;
  paths: RoutePath[];
  candidateDefault?: boolean;
}

function prefixMask(bits: number): string {
  return numberToIpv4(bits === 0 ? 0 : Number((0xffffffffn << BigInt(32 - bits)) & 0xffffffffn));
}

/** Bandwidth in Mbps of an interface type (IOS defaults). */
function bandwidthMbps(name: string): number {
  if (name.startsWith('GigabitEthernet')) return 1000;
  if (name.startsWith('FastEthernet')) return 100;
  if (name.startsWith('Serial')) return 1.544;
  if (name.startsWith('Loopback')) return 8000;
  return 10;
}

/** OSPF cost of an interface: `ip ospf cost`, else reference bandwidth / bandwidth, at least 1. */
export function ospfCost(state: DeviceState, name: string, process: number): number {
  const set = state.interfaces[name]?.ospf?.cost;
  if (set !== undefined) return set;
  if (name.startsWith('Loopback')) return 1;
  const ref = state.ospf[process]?.refBwMbps ?? 100;
  return Math.max(1, Math.floor(ref / bandwidthMbps(name.split('.')[0]!)));
}

function inSubnet(address: string, prefix: string, mask: string): boolean {
  return networkOf(address, mask) === prefix;
}

function connectedRoutes(devices: Devices, links: LabLink[], device: string): Route[] {
  const out: Route[] = [];
  for (const [name, intf] of Object.entries(devices[device]!.interfaces)) {
    const ip = intf.ipv4[0];
    if (!ip || !interfaceStatus(devices, links, device, name).protocol) continue;
    out.push({
      code: 'C',
      prefix: networkOf(ip.address, ip.mask),
      mask: ip.mask,
      ad: 0,
      metric: 0,
      paths: [{ intf: name }],
    });
    if (ip.mask !== '255.255.255.255') {
      out.push({
        code: 'L',
        prefix: ip.address,
        mask: '255.255.255.255',
        ad: 0,
        metric: 0,
        paths: [{ intf: name }],
      });
    }
  }
  return out;
}

interface Spf {
  /** Router → cost from the source. */
  dist: Map<string, number>;
  /** Router → first hops (neighbor address and outgoing interface) on the best paths. */
  first: Map<string, RoutePath[]>;
}

function spf(devices: Devices, links: LabLink[], source: string): Spf {
  const dist = new Map<string, number>([[source, 0]]);
  const first = new Map<string, RoutePath[]>([[source, []]]);
  const done = new Set<string>();
  while (true) {
    let u: string | undefined;
    for (const [d, c] of dist) if (!done.has(d) && (u === undefined || c < dist.get(u)!)) u = d;
    if (u === undefined) break;
    done.add(u);
    const state = devices[u]!;
    const mine = ospfInterfaces(state);
    for (const n of ospfNeighbors(devices, links, u)) {
      if (!n.full) continue;
      const cost = dist.get(u)! + ospfCost(state, n.intf, mine[n.intf]!.process);
      const hops: RoutePath[] =
        u === source ? [{ nextHop: n.address, intf: n.intf }] : first.get(u)!;
      const known = dist.get(n.device);
      if (known === undefined || cost < known) {
        dist.set(n.device, cost);
        first.set(n.device, [...hops]);
      } else if (cost === known && !done.has(n.device)) {
        const list = first.get(n.device)!;
        for (const h of hops) {
          if (!list.some((x) => x.nextHop === h.nextHop && x.intf === h.intf)) list.push(h);
        }
      }
    }
  }
  return { dist, first };
}

function ospfRoutes(devices: Devices, links: LabLink[], device: string): Route[] {
  const state = devices[device]!;
  if (Object.keys(state.ospf).length === 0) return [];
  const { dist, first } = spf(devices, links, device);
  const best = new Map<string, Route>();
  const maxPaths = Object.values(state.ospf)[0]?.maximumPaths ?? 4;
  const offer = (key: string, route: Route) => {
    const have = best.get(key);
    if (!have || route.metric < have.metric) best.set(key, route);
    else if (route.metric === have.metric) {
      for (const p of route.paths) {
        if (!have.paths.some((x) => x.nextHop === p.nextHop && x.intf === p.intf))
          have.paths.push(p);
      }
    }
  };
  for (const [router, cost] of dist) {
    if (router === device) continue;
    const r = devices[router]!;
    for (const [name, o] of Object.entries(ospfInterfaces(r))) {
      if (!interfaceStatus(devices, links, router, name).protocol) continue;
      const prefix = networkOf(o.address, o.mask);
      const metric = cost + ospfCost(r, name, o.process);
      offer(`${prefix}/${o.mask}`, {
        code: 'O',
        prefix,
        mask: o.mask,
        ad: 110,
        metric,
        paths: first.get(router)!.map((p) => ({ ...p })),
      });
    }
    // default-information originate: an E2 default route with metric 1.
    const origin = Object.values(r.ospf).some((p) => p.defaultInfoOriginate);
    const hasDefault = r.staticRoutes.some((s) => s.prefix === '0.0.0.0' && s.mask === '0.0.0.0');
    if (origin && hasDefault) {
      offer('0.0.0.0/0.0.0.0', {
        code: 'O E2',
        prefix: '0.0.0.0',
        mask: '0.0.0.0',
        ad: 110,
        metric: 1,
        paths: first.get(router)!.map((p) => ({ ...p })),
        candidateDefault: true,
      });
    }
  }
  return [...best.values()].map((r) => ({ ...r, paths: r.paths.slice(0, maxPaths) }));
}

/** The routes in the table, best administrative distance per prefix. */
export function routingTable(devices: Devices, links: LabLink[], device: string): Route[] {
  const state = devices[device]!;
  if (!state.ipRouting) return connectedRoutes(devices, links, device);
  const connected = connectedRoutes(devices, links, device);
  const ospf = ospfRoutes(devices, links, device);
  const resolvable = (nh: string) =>
    connected.some((r) => r.code === 'C' && inSubnet(nh, r.prefix, r.mask)) ||
    ospf.some((r) => inSubnet(nh, r.prefix, r.mask) && r.mask !== '0.0.0.0');
  const statics: Route[] = [];
  for (const s of state.staticRoutes) {
    const ad = s.ad ?? 1;
    if (s.exitIf && !interfaceStatus(devices, links, device, s.exitIf).protocol) continue;
    if (!s.exitIf && s.nextHop && !resolvable(s.nextHop)) continue;
    const path: RoutePath = { nextHop: s.nextHop, intf: s.exitIf };
    const same = statics.find((r) => r.prefix === s.prefix && r.mask === s.mask);
    if (same && same.ad === ad) same.paths.push(path);
    else if (!same || ad < same.ad) {
      if (same) statics.splice(statics.indexOf(same), 1);
      statics.push({
        code: 'S',
        prefix: s.prefix,
        mask: s.mask,
        ad,
        metric: 0,
        paths: [path],
        candidateDefault: s.prefix === '0.0.0.0' && s.mask === '0.0.0.0',
      });
    }
  }
  const table = new Map<string, Route>();
  for (const r of [...connected, ...statics, ...ospf]) {
    const key = `${r.prefix}/${r.mask}`;
    const have = table.get(key);
    if (!have || r.ad < have.ad) table.set(key, r);
  }
  return [...table.values()];
}

// ---------- show ip route ----------

function classful(prefix: string): { net: string; bits: number } {
  const first = Number(prefix.split('.')[0]);
  const bits = first < 128 ? 8 : first < 192 ? 16 : 24;
  return { net: networkOf(prefix, prefixMask(bits)), bits };
}

function codeText(r: Route): string {
  if (r.code === 'O E2') return r.candidateDefault ? 'O*E2' : 'O E2';
  return r.candidateDefault ? `${r.code}*` : r.code;
}

function pathText(r: Route, p: RoutePath): string {
  if (r.code === 'C' || r.code === 'L') return `is directly connected, ${p.intf}`;
  if (r.code === 'S') {
    if (!p.nextHop) return `is directly connected, ${p.intf}`;
    return `[${r.ad}/${r.metric}] via ${p.nextHop}${p.intf ? `, ${p.intf}` : ''}`;
  }
  return `[${r.ad}/${r.metric}] via ${p.nextHop}, 00:00:12, ${p.intf}`;
}

function entryLines(r: Route, dest: string, width: number): string[] {
  const head = `${codeText(r).padEnd(width)}${dest} `;
  const [firstPath, ...more] = r.paths;
  const lines = [`${head}${pathText(r, firstPath!)}`];
  const indent = ' '.repeat(head.length);
  for (const p of more) lines.push(`${indent}${pathText(r, p)}`);
  return lines;
}

const byAddress = (a: Route, b: Route) =>
  (ipv4ToNumber(a.prefix) ?? 0) - (ipv4ToNumber(b.prefix) ?? 0) ||
  maskToPrefix(a.mask) - maskToPrefix(b.mask);

/** `show ip route` lines (without the Codes legend, like NetDrill's stored outputs). */
export function showIpRoute(
  devices: Devices,
  links: LabLink[],
  device: string,
  only?: 'static' | 'connected' | 'ospf',
): string[] {
  const all = routingTable(devices, links, device);
  const def = all.find((r) => r.candidateDefault);
  const gateway = def
    ? `Gateway of last resort is ${def.paths[0]?.nextHop ?? '0.0.0.0'} to network 0.0.0.0`
    : 'Gateway of last resort is not set';
  const keep = (r: Route) =>
    !only ||
    (only === 'static' && r.code === 'S') ||
    (only === 'connected' && (r.code === 'C' || r.code === 'L')) ||
    (only === 'ospf' && r.code.startsWith('O'));
  const routes = all.filter(keep).sort(byAddress);
  const out = [gateway, ''];
  const groups = new Map<string, Route[]>();
  for (const r of routes) {
    const c = classful(r.prefix);
    const key = r.mask === '0.0.0.0' ? 'default' : `${c.net}/${c.bits}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  for (const [key, list] of groups) {
    const c = classful(list[0]!.prefix);
    const single = list.length === 1 && maskToPrefix(list[0]!.mask) === c.bits;
    if (key === 'default' || single) {
      for (const r of list) out.push(...entryLines(r, `${r.prefix}/${maskToPrefix(r.mask)}`, 6));
      continue;
    }
    const masks = new Set(list.map((r) => r.mask));
    const n = list.length;
    if (masks.size > 1) {
      out.push(`      ${c.net}/${c.bits} is variably subnetted, ${n} subnets, ${masks.size} masks`);
      for (const r of list) out.push(...entryLines(r, `${r.prefix}/${maskToPrefix(r.mask)}`, 9));
    } else {
      out.push(`      ${c.net}/${maskToPrefix(list[0]!.mask)} is subnetted, ${n} subnets`);
      for (const r of list) out.push(...entryLines(r, r.prefix, 9));
    }
  }
  return out;
}
