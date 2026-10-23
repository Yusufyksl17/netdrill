import {
  interfaceStatus,
  ospfNeighbors,
  trunkOperational,
  allowedVlans,
  vlanPorts,
} from './derive';
import type { Devices, LabLink } from './derive';
import { showIpRoute } from './routes';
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
    default:
      return undefined;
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
];
