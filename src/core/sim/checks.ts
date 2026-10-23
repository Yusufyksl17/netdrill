import {
  allowedVlans,
  interfaceStatus,
  ospfInterfaces,
  ospfNeighbors,
  ospfRouterId,
  trunkOperational,
  vlanPorts,
  type Devices,
  type LabLink,
} from './derive';
import { routingTable } from './routes';
import type { DeviceState } from './state';

/**
 * Lab checks (spec §4.4 `StateCheck`): a path into one device's view and a comparison. The view
 * is the device state plus what it means on the cabled network, so a check can ask for the
 * effect ("OSPF runs on G0/0 in area 0") instead of one way of typing it. Fields:
 *
 * - everything in `DeviceState` (`hostname`, `vlans`, `interfaces`, `staticRoutes`, `ospf` …)
 * - `linkUp`: interfaces whose line protocol is up
 * - `trunks`: ports that trunk and are up; `trunkVlans[port]`: VLANs allowed on that trunk
 * - `accessPorts[vlan]`: ports listed under the VLAN in `show vlan brief`
 * - `ospfInterfaces[intf]`: `{ process, area, passive, address, mask }` where OSPF runs
 * - `ospfNeighbors`: lab devices this one has a FULL adjacency with
 * - `routerId[process]`: the OSPF router ID in use
 * - `routes`: `{ code, prefix, mask, nextHops, intfs }` in the routing table
 * - `subinterfaces`: `{ intf, vlan, native, address, mask }` of each 802.1Q subinterface
 */

export interface StateCheck {
  device: string;
  path: (string | number)[];
  op: 'eq' | 'neq' | 'includes' | 'excludes' | 'exists' | 'absent';
  value?: unknown;
}

export type DeviceView = DeviceState & {
  linkUp: string[];
  trunks: string[];
  trunkVlans: Record<string, number[]>;
  accessPorts: Record<number, string[]>;
  ospfInterfaces: ReturnType<typeof ospfInterfaces>;
  ospfNeighbors: string[];
  routerId: Record<number, string>;
  routes: { code: string; prefix: string; mask: string; nextHops: string[]; intfs: string[] }[];
  subinterfaces: { intf: string; vlan: number; native: boolean; address?: string; mask?: string }[];
};

export function deviceView(devices: Devices, links: LabLink[], device: string): DeviceView {
  const state = devices[device]!;
  const names = Object.keys(state.interfaces);
  const up = names.filter((n) => interfaceStatus(devices, links, device, n).protocol);
  const trunks = up.filter((n) => trunkOperational(devices, links, device, n));
  const routerId: Record<number, string> = {};
  for (const id of Object.keys(state.ospf).map(Number)) {
    const rid = ospfRouterId(devices, links, device, id);
    if (rid) routerId[id] = rid;
  }
  return {
    ...structuredClone(state),
    linkUp: up,
    trunks,
    trunkVlans: Object.fromEntries(
      trunks.map((n) => [n, allowedVlans(state.interfaces[n]!.switchport!)]),
    ),
    accessPorts: vlanPorts(devices, links, device),
    ospfInterfaces: ospfInterfaces(state),
    ospfNeighbors: ospfNeighbors(devices, links, device)
      .filter((n) => n.full)
      .map((n) => n.device),
    routerId,
    routes: routingTable(devices, links, device).map((r) => ({
      code: r.code,
      prefix: r.prefix,
      mask: r.mask,
      nextHops: r.paths.flatMap((p) => (p.nextHop ? [p.nextHop] : [])),
      intfs: r.paths.flatMap((p) => (p.intf ? [p.intf] : [])),
    })),
    subinterfaces: names.flatMap((n) => {
      const i = state.interfaces[n]!;
      if (!i.dot1q) return [];
      return [{ intf: n, ...i.dot1q, address: i.ipv4[0]?.address, mask: i.ipv4[0]?.mask }];
    }),
  };
}

function lookup(root: unknown, path: (string | number)[]): unknown {
  let cur = root;
  for (const key of path) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[String(key)];
  }
  return cur;
}

/** Equal, with numbers and their decimal text treated alike (params fill values in as text). */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  const prim = (v: unknown) =>
    typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
  // Names are compared without case, as type-command answers are (spec §4.4 nameCase).
  if (prim(a) && prim(b)) return String(a).toLowerCase() === String(b).toLowerCase();
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => same(x, b[i]));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return (
      ka.length === kb.length &&
      ka.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
    );
  }
  return false;
}

/** An object value matches an element that has at least those fields (arrays: those items). */
function matches(element: unknown, want: unknown): boolean {
  if (want && typeof want === 'object' && !Array.isArray(want)) {
    if (!element || typeof element !== 'object') return false;
    return Object.entries(want).every(([k, v]) => {
      const got = (element as Record<string, unknown>)[k];
      if (Array.isArray(v) && Array.isArray(got))
        return v.every((x) => got.some((g) => same(g, x)));
      return matches(got, v);
    });
  }
  return same(element, want);
}

function includes(target: unknown, value: unknown): boolean {
  if (Array.isArray(target)) return target.some((x) => matches(x, value));
  return false;
}

export function evaluateCheck(check: StateCheck, views: Record<string, DeviceView>): boolean {
  const view = views[check.device];
  if (!view) return false;
  const target = lookup(view, check.path);
  switch (check.op) {
    case 'eq':
      return same(target, check.value);
    case 'neq':
      return !same(target, check.value);
    case 'includes':
      return includes(target, check.value);
    case 'excludes':
      return !includes(target, check.value);
    case 'exists':
      return target !== undefined;
    case 'absent':
      return target === undefined;
  }
}
