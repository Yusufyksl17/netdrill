import { maskToPrefix } from './apply';
import {
  interfaceStatus,
  ospfInterfaces,
  ospfNeighbors,
  ospfRouterId,
  trunkOperational,
  allowedVlans,
  vlanPorts,
} from './derive';
import type { Devices, LabLink } from './derive';
import { ospfCost, showIpRoute } from './routes';
import { interfaceOrder, isSwitch, type DeviceState, type InterfaceState } from './state';

/**
 * Show outputs generated from the simulated state, so the learner can verify their own work in
 * a lab. Formats follow IOS 15 / Packet Tracer; each one is listed in docs/VERIFY.md (V-3xx).
 */

/** `GigabitEthernet0/1` → `Gi0/1` (the short names IOS uses in tables). */
export function shortName(name: string): string {
  const map: [string, string][] = [
    ['TenGigabitEthernet', 'Te'],
    ['GigabitEthernet', 'Gi'],
    ['FastEthernet', 'Fa'],
    ['Port-channel', 'Po'],
    ['Serial', 'Se'],
    ['Loopback', 'Lo'],
    ['Ethernet', 'Et'],
  ];
  for (const [long, short] of map)
    if (name.startsWith(long)) return short + name.slice(long.length);
  return name;
}

/** `[10, 11, 12, 20]` → `10-12,20`. */
export function vlanText(vlans: number[]): string {
  const sorted = [...new Set(vlans)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j++;
    out.push(j > i ? `${sorted[i]}-${sorted[j]}` : String(sorted[i]));
    i = j + 1;
  }
  return out.join(',');
}

// ---------- show running-config ----------

function switchportLines(state: DeviceState, intf: InterfaceState): string[] {
  const sw = intf.switchport!;
  if (!sw.enabled) return [' no switchport'];
  const out: string[] = [];
  if (state.model === 'c3560' && sw.trunk.encapsulation !== 'negotiate') {
    out.push(` switchport trunk encapsulation ${sw.trunk.encapsulation}`);
  }
  if (sw.trunk.nativeVlan !== 1) out.push(` switchport trunk native vlan ${sw.trunk.nativeVlan}`);
  if (sw.trunk.allowed !== 'all') {
    out.push(
      ` switchport trunk allowed vlan ${sw.trunk.allowed.length === 0 ? 'none' : vlanText(sw.trunk.allowed)}`,
    );
  }
  if (sw.accessVlan !== 1) out.push(` switchport access vlan ${sw.accessVlan}`);
  if (sw.mode !== 'dynamic auto') out.push(` switchport mode ${sw.mode}`);
  if (sw.trunk.nonegotiate) out.push(' switchport nonegotiate');
  if (sw.voiceVlan !== undefined) out.push(` switchport voice vlan ${sw.voiceVlan}`);
  return out;
}

function interfaceLines(state: DeviceState, name: string): string[] {
  const intf = state.interfaces[name]!;
  const out = [`interface ${name}`];
  if (intf.description) out.push(` description ${intf.description}`);
  if (intf.dot1q)
    out.push(` encapsulation dot1Q ${intf.dot1q.vlan}${intf.dot1q.native ? ' native' : ''}`);
  if (intf.switchport) out.push(...switchportLines(state, intf));
  const routed = !intf.switchport?.enabled;
  if (routed) {
    const ip = intf.ipv4[0];
    out.push(ip ? ` ip address ${ip.address} ${ip.mask}` : ' no ip address');
  }
  const o = intf.ospf;
  if (o?.hello !== undefined) out.push(` ip ospf hello-interval ${o.hello}`);
  if (o?.dead !== undefined) out.push(` ip ospf dead-interval ${o.dead}`);
  if (o?.networkType) out.push(` ip ospf network ${o.networkType}`);
  if (o?.priority !== undefined) out.push(` ip ospf priority ${o.priority}`);
  if (o?.cost !== undefined) out.push(` ip ospf cost ${o.cost}`);
  if (o?.process !== undefined) out.push(` ip ospf ${o.process} area ${o.area}`);
  if (intf.channelGroup)
    out.push(` channel-group ${intf.channelGroup.id} mode ${intf.channelGroup.mode}`);
  if (intf.shutdown) out.push(' shutdown');
  return out;
}

export function showRunningConfig(state: DeviceState): string[] {
  const out = ['! NetDrill shows the parts of the configuration this lab simulates.', '!'];
  out.push(`hostname ${state.hostname}`, '!');
  if (isSwitch(state.model) && state.ipRouting) out.push('ip routing', '!');
  for (const name of interfaceOrder(state)) out.push(...interfaceLines(state, name), '!');
  for (const [id, p] of Object.entries(state.ospf)) {
    out.push(`router ospf ${id}`);
    if (p.routerId) out.push(` router-id ${p.routerId}`);
    if (p.refBwMbps !== undefined) out.push(` auto-cost reference-bandwidth ${p.refBwMbps}`);
    if (p.passiveDefault) {
      out.push(' passive-interface default');
      for (const n of p.notPassive) out.push(` no passive-interface ${n}`);
    } else {
      for (const n of p.passive) out.push(` passive-interface ${n}`);
    }
    for (const n of p.networks) out.push(` network ${n.addr} ${n.wildcard} area ${n.area}`);
    if (p.defaultInfoOriginate) out.push(' default-information originate');
    if (p.maximumPaths !== undefined) out.push(` maximum-paths ${p.maximumPaths}`);
    out.push('!');
  }
  if (state.defaultGateway) out.push(`ip default-gateway ${state.defaultGateway}`);
  for (const r of state.staticRoutes) {
    const parts = [`ip route ${r.prefix} ${r.mask}`];
    if (r.exitIf) parts.push(r.exitIf);
    if (r.nextHop) parts.push(r.nextHop);
    if (r.ad !== undefined) parts.push(String(r.ad));
    out.push(parts.join(' '));
  }
  if (state.defaultGateway || state.staticRoutes.length > 0) out.push('!');
  out.push('end');
  return out;
}

// ---------- show ip interface brief ----------

export function showIpInterfaceBrief(devices: Devices, links: LabLink[], device: string): string[] {
  const state = devices[device]!;
  const out = ['Interface              IP-Address      OK? Method Status                Protocol'];
  for (const name of interfaceOrder(state)) {
    const ip = state.interfaces[name]!.ipv4[0];
    const st = interfaceStatus(devices, links, device, name);
    const col = (text: string, width: number) =>
      text.length >= width ? `${text} ` : text.padEnd(width);
    out.push(
      col(name, 23) +
        col(ip?.address ?? 'unassigned', 16) +
        'YES ' +
        col(ip ? 'manual' : 'unset', 7) +
        col(st.status, 22) +
        (st.protocol ? 'up' : 'down'),
    );
  }
  return out;
}

// ---------- show vlan brief ----------

const RESERVED_VLANS: [number, string][] = [
  [1002, 'fddi-default'],
  [1003, 'token-ring-default'],
  [1004, 'fddinet-default'],
  [1005, 'trnet-default'],
];

export function showVlanBrief(devices: Devices, links: LabLink[], device: string): string[] {
  const state = devices[device]!;
  const ports = vlanPorts(devices, links, device);
  const out = [
    'VLAN Name                             Status    Ports',
    '---- -------------------------------- --------- -------------------------------',
  ];
  const ids = Object.keys(state.vlans)
    .map(Number)
    .sort((a, b) => a - b);
  for (const id of ids) {
    const name = state.vlans[id]!.name.slice(0, 32);
    const members = (ports[id] ?? []).map(shortName);
    const head = `${String(id).padEnd(5)}${name.padEnd(33)}${'active'.padEnd(10)}`;
    if (members.length === 0) out.push(head.trimEnd());
    for (let i = 0; i < members.length; i += 4) {
      const chunk = members.slice(i, i + 4).join(', ');
      out.push((i === 0 ? head : ' '.repeat(48)) + chunk);
    }
  }
  for (const [id, name] of RESERVED_VLANS) {
    out.push(`${String(id).padEnd(5)}${name.padEnd(33)}act/unsup`);
  }
  return out;
}

// ---------- show interfaces trunk ----------

export function showInterfacesTrunk(devices: Devices, links: LabLink[], device: string): string[] {
  const state = devices[device]!;
  const trunks = interfaceOrder(state).filter(
    (n) =>
      trunkOperational(devices, links, device, n) &&
      interfaceStatus(devices, links, device, n).protocol,
  );
  if (trunks.length === 0) return [];
  const rows = trunks.map((n) => {
    const sw = state.interfaces[n]!.switchport!;
    const allowed = allowedVlans(sw);
    const active = allowed.filter((v) => state.vlans[v] !== undefined);
    return { n: shortName(n), sw, allowed, active };
  });
  const out = ['Port        Mode             Encapsulation  Status        Native vlan'];
  for (const r of rows) {
    const mode = r.sw.mode === 'trunk' ? 'on' : r.sw.mode.replace('dynamic ', '');
    const encap =
      state.model === 'c3560' && r.sw.trunk.encapsulation === 'negotiate' ? 'n-802.1q' : '802.1q';
    out.push(
      `${r.n.padEnd(12)}${mode.padEnd(17)}${encap.padEnd(15)}${'trunking'.padEnd(14)}${r.sw.trunk.nativeVlan}`,
    );
  }
  const section = (title: string, list: (r: (typeof rows)[number]) => number[]) => {
    out.push('', `Port        ${title}`);
    for (const r of rows) {
      const vlans = list(r);
      out.push(`${r.n.padEnd(12)}${vlans.length > 0 ? vlanText(vlans) : 'none'}`);
    }
  };
  section('Vlans allowed on trunk', (r) => r.allowed);
  section('Vlans allowed and active in management domain', (r) => r.active);
  section('Vlans in spanning tree forwarding state and not pruned', (r) => r.active);
  return out;
}

// ---------- show ip ospf neighbor ----------

export function showIpOspfNeighbor(devices: Devices, links: LabLink[], device: string): string[] {
  const list = ospfNeighbors(devices, links, device);
  if (list.length === 0) return [];
  const out = ['Neighbor ID     Pri   State           Dead Time   Address         Interface'];
  for (const n of list) {
    out.push(
      `${n.routerId.padEnd(16)}${String(n.priority).padStart(3)}   ${n.state.padEnd(16)}${'00:00:35'.padEnd(12)}${n.address.padEnd(16)}${n.intf}`,
    );
  }
  return out;
}

// ---------- show ip ospf interface ----------

interface OspfIntfView {
  name: string;
  process: number;
  area: number;
  address: string;
  prefix: number;
  cost: number;
  up: boolean;
  status: string;
  passive: boolean;
  loopback: boolean;
  p2p: boolean;
  priority: number;
  hello: number;
  dead: number;
  /** Interface state as IOS prints it: DR, BDR, DROTHER, POINT_TO_POINT, LOOPBACK or DOWN. */
  state: string;
  dr?: { id: string; address: string };
  bdr?: { id: string; address: string };
  neighbors: { id: string; role: string; full: boolean }[];
  routerId: string;
}

/**
 * The OSPF view of each interface. Labs have at most two routers on a segment, so the DR is the
 * higher priority (then router ID) of the two, as in `ospfNeighbors`. A router alone on a
 * broadcast segment (passive, or no adjacency) is DR itself.
 */
function ospfInterfaceViews(devices: Devices, links: LabLink[], device: string): OspfIntfView[] {
  const state = devices[device]!;
  const mine = ospfInterfaces(state);
  const nbrs = ospfNeighbors(devices, links, device);
  const out: OspfIntfView[] = [];
  for (const name of interfaceOrder(state)) {
    const o = mine[name];
    if (!o) continue;
    const intf = state.interfaces[name]!;
    const st = interfaceStatus(devices, links, device, name);
    const routerId = ospfRouterId(devices, links, device, o.process) ?? '0.0.0.0';
    const loopback = name.startsWith('Loopback');
    const p2p = !loopback && intf.ospf?.networkType === 'point-to-point';
    const priority = intf.ospf?.priority ?? 1;
    const hello = intf.ospf?.hello ?? 10;
    const dead = intf.ospf?.dead ?? hello * 4;
    const here = nbrs.filter((n) => n.intf === name);
    const view: OspfIntfView = {
      name,
      process: o.process,
      area: o.area,
      address: o.address,
      prefix: maskToPrefix(o.mask),
      cost: ospfCost(state, name, o.process),
      up: st.protocol,
      status: st.status,
      passive: o.passive,
      loopback,
      p2p,
      priority,
      hello,
      dead,
      state: 'DOWN',
      neighbors: here.map((n) => ({
        id: n.routerId,
        role: n.state.split('/')[1]!.trim(),
        full: n.full,
      })),
      routerId,
    };
    if (st.protocol) {
      const self = { id: routerId, address: o.address };
      const peer = here[0];
      const other = peer ? { id: peer.routerId, address: peer.address } : undefined;
      const peerRole = view.neighbors[0]?.role;
      if (loopback) view.state = 'LOOPBACK';
      else if (p2p) view.state = 'POINT_TO_POINT';
      else if (priority === 0 && (!peer || peerRole === 'DROTHER')) view.state = 'DROTHER';
      else if (priority === 0) {
        view.state = 'DROTHER';
        view.dr = other;
      } else if (!peer || peerRole === 'DROTHER') {
        view.state = 'DR';
        view.dr = self;
      } else if (peerRole === 'DR') {
        view.state = 'BDR';
        view.dr = other;
        view.bdr = self;
      } else {
        view.state = 'DR';
        view.dr = self;
        view.bdr = other;
      }
    }
    out.push(view);
  }
  return out;
}

function ospfInterfaceLines(v: OspfIntfView): string[] {
  const out = [
    `${v.name} is ${v.status}, line protocol is ${v.up ? 'up' : 'down'}`,
    `  Internet Address ${v.address}/${v.prefix}, Area ${v.area}`,
  ];
  const type = v.loopback ? 'LOOPBACK' : v.p2p ? 'POINT_TO_POINT' : 'BROADCAST';
  out.push(
    `  Process ID ${v.process}, Router ID ${v.routerId}, Network Type ${type}, Cost: ${v.cost}`,
  );
  if (v.loopback) {
    out.push('  Loopback interface is treated as a stub Host');
    return out;
  }
  out.push(
    v.p2p
      ? `  Transmit Delay is 1 sec, State ${v.state}`
      : `  Transmit Delay is 1 sec, State ${v.state}, Priority ${v.priority}`,
  );
  if (!v.p2p) {
    out.push(
      v.dr
        ? `  Designated Router (ID) ${v.dr.id}, Interface address ${v.dr.address}`
        : '  No designated router on this network',
      v.bdr
        ? `  Backup Designated router (ID) ${v.bdr.id}, Interface address ${v.bdr.address}`
        : '  No backup designated router on this network',
    );
  }
  out.push(
    `  Timer intervals configured, Hello ${v.hello}, Dead ${v.dead}, Wait ${v.dead}, Retransmit 5`,
  );
  if (!v.up) return out;
  out.push(v.passive ? '    No Hellos (Passive interface)' : '    Hello due in 00:00:05');
  const adjacent = v.neighbors.filter((n) => n.full);
  out.push(
    `  Neighbor Count is ${v.neighbors.length}, Adjacent neighbor count is ${adjacent.length}`,
  );
  for (const n of adjacent) {
    const role =
      n.role === 'DR'
        ? '  (Designated Router)'
        : n.role === 'BDR'
          ? '  (Backup Designated Router)'
          : '';
    out.push(`    Adjacent with neighbor ${n.id}${role}`);
  }
  return out;
}

export function showIpOspfInterface(
  devices: Devices,
  links: LabLink[],
  device: string,
  only?: string,
): string[] {
  const views = ospfInterfaceViews(devices, links, device);
  if (only !== undefined) {
    const v = views.find((x) => x.name.toLowerCase() === only);
    if (v) return ospfInterfaceLines(v);
    // An interface where OSPF is not enabled gets one message line (Packet Tracer, V-320).
    const name =
      Object.keys(devices[device]!.interfaces).find((n) => n.toLowerCase() === only) ?? only;
    return [`%OSPF: OSPF not enabled on ${name}`];
  }
  return views.flatMap((v) => ospfInterfaceLines(v));
}

export function showIpOspfInterfaceBrief(
  devices: Devices,
  links: LabLink[],
  device: string,
): string[] {
  const views = ospfInterfaceViews(devices, links, device);
  if (views.length === 0) return [];
  const out = ['Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C'];
  for (const v of views) {
    const full = v.neighbors.filter((n) => n.full).length;
    const state = v.loopback ? 'LOOP' : v.p2p && v.up ? 'P2P' : v.state;
    out.push(
      shortName(v.name).padEnd(13) +
        String(v.process).padEnd(6) +
        String(v.area).padEnd(16) +
        `${v.address}/${v.prefix}`.padEnd(19) +
        String(v.cost).padEnd(6) +
        state.padEnd(6) +
        `${full}/${v.neighbors.length}`,
    );
  }
  return out;
}

// ---------- show ip protocols (OSPF) ----------

/** Router IDs of the other routers in the OSPF domain (reached over FULL adjacencies). */
function ospfSources(devices: Devices, links: LabLink[], device: string): string[] {
  const seen = new Set([device]);
  const queue = [device];
  while (queue.length > 0) {
    const d = queue.shift()!;
    for (const n of ospfNeighbors(devices, links, d)) {
      if (!n.full || seen.has(n.device)) continue;
      seen.add(n.device);
      queue.push(n.device);
    }
  }
  seen.delete(device);
  const ids: string[] = [];
  for (const d of seen) {
    const p = Object.keys(devices[d]!.ospf)[0];
    const id = p === undefined ? undefined : ospfRouterId(devices, links, d, Number(p));
    if (id) ids.push(id);
  }
  return ids.sort();
}

export function showIpProtocols(
  devices: Devices,
  links: LabLink[],
  device: string,
): string[] | undefined {
  const state = devices[device]!;
  const processes = Object.entries(state.ospf);
  if (processes.length === 0) return undefined;
  const out: string[] = [];
  for (const [id, p] of processes) {
    const views = ospfInterfaceViews(devices, links, device).filter(
      (v) => v.process === Number(id),
    );
    const areas = new Set([...p.networks.map((n) => n.area), ...views.map((v) => v.area)]);
    out.push(
      `Routing Protocol is "ospf ${id}"`,
      '  Outgoing update filter list for all interfaces is not set',
      '  Incoming update filter list for all interfaces is not set',
      `  Router ID ${ospfRouterId(devices, links, device, Number(id)) ?? '0.0.0.0'}`,
      `  Number of areas in this router is ${areas.size}. ${areas.size} normal 0 stub 0 nssa`,
      `  Maximum path: ${p.maximumPaths ?? 4}`,
      '  Routing for Networks:',
      ...p.networks.map((n) => `    ${n.addr} ${n.wildcard} area ${n.area}`),
    );
    const direct = views.filter((v) => state.interfaces[v.name]!.ospf?.process !== undefined);
    if (direct.length > 0) {
      out.push(`  Routing on Interfaces Configured Explicitly (Area ${direct[0]!.area}):`);
      for (const v of direct) out.push(`    ${v.name}`);
    }
    const passive = views.filter((v) => v.passive && !v.loopback);
    if (passive.length > 0) {
      out.push('  Passive Interface(s):', ...passive.map((v) => `    ${v.name}`));
    }
    out.push('  Routing Information Sources:', '    Gateway         Distance      Last Update');
    for (const src of ospfSources(devices, links, device)) {
      out.push(`    ${src.padEnd(16)}${'110'.padStart(8)}      00:00:12`);
    }
    out.push('  Distance: (default is 110)');
  }
  return out;
}

/** Show commands a lab generates from the state, by normalised command (lower case). */
export function generatedShow(
  command: string,
  devices: Devices,
  links: LabLink[],
  device: string,
): string[] | undefined {
  const state = devices[device]!;
  switch (command) {
    case 'show running-config':
      return showRunningConfig(state);
    case 'show ip interface brief':
      return showIpInterfaceBrief(devices, links, device);
    case 'show vlan brief':
      return isSwitch(state.model) ? showVlanBrief(devices, links, device) : undefined;
    case 'show interfaces trunk':
      return isSwitch(state.model) ? showInterfacesTrunk(devices, links, device) : undefined;
    case 'show ip route':
    case 'show ip route static':
    case 'show ip route connected':
    case 'show ip route ospf': {
      // A Layer 2 switch has no routing table (its output is a different one).
      if (!state.ipRouting) return undefined;
      const only = command.split(' ')[3] as 'static' | 'connected' | 'ospf' | undefined;
      return showIpRoute(devices, links, device, only);
    }
    case 'show ip ospf neighbor':
      return showIpOspfNeighbor(devices, links, device);
    case 'show ip ospf interface':
      return Object.keys(state.ospf).length > 0
        ? showIpOspfInterface(devices, links, device)
        : undefined;
    case 'show ip ospf interface brief':
      return Object.keys(state.ospf).length > 0
        ? showIpOspfInterfaceBrief(devices, links, device)
        : undefined;
    case 'show ip protocols':
      return showIpProtocols(devices, links, device);
    default: {
      const one = /^show ip ospf interface (\S+)$/.exec(command);
      if (one && Object.keys(state.ospf).length > 0)
        return showIpOspfInterface(devices, links, device, one[1]);
      return undefined;
    }
  }
}

/** The generated show commands, for the "available commands" list. */
export const GENERATED_SHOW = [
  'show running-config',
  'show ip interface brief',
  'show vlan brief',
  'show interfaces trunk',
  'show ip route',
  'show ip ospf neighbor',
  'show ip ospf interface',
  'show ip ospf interface brief',
  'show ip protocols',
];
