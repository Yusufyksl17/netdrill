import { parseInterface } from '../engine/interfaces';
import type { Topology } from '../content/schema';

/**
 * Topology helpers shared by the SVG renderer and the checks (spec §4.6, §7.6). Pure.
 */

const TYPE_NAMES: Record<Topology['devices'][number]['type'], string> = {
  router: 'router',
  l2switch: 'switch',
  l3switch: 'layer 3 switch',
  pc: 'PC',
  server: 'server',
  cloud: 'cloud',
};

const LINK_NAMES: Record<NonNullable<Topology['links'][number]['kind']>, string> = {
  ethernet: 'Ethernet link',
  serial: 'serial link',
  trunk: 'trunk',
  etherchannel: 'EtherChannel',
};

/** Short interface label as printed on diagrams: `GigabitEthernet0/1` → `G0/1`. */
export function shortInterface(name: string): string {
  const parsed = parseInterface(name);
  if (!parsed) return name;
  const short: Record<string, string> = {
    FastEthernet: 'F',
    GigabitEthernet: 'G',
    TenGigabitEthernet: 'Te',
    Ethernet: 'E',
    Serial: 'S',
    Loopback: 'Lo',
    'Port-channel': 'Po',
    Vlan: 'Vl',
  };
  const sub = parsed.subinterface !== undefined ? `.${parsed.subinterface}` : '';
  return `${short[parsed.type] ?? parsed.type}${parsed.numbers.join('/')}${sub}`;
}

export function deviceLabel(d: Topology['devices'][number]): string {
  return d.label ?? d.id;
}

/** Spoken description of a device (aria-label). */
export function describeDevice(topo: Topology, id: string): string {
  const d = topo.devices.find((x) => x.id === id);
  if (!d) return id;
  const links = topo.links.filter((l) => l.a[0] === id || l.b[0] === id).length;
  return `${deviceLabel(d)}, ${TYPE_NAMES[d.type]}, ${links} ${links === 1 ? 'link' : 'links'}`;
}

/** Spoken description of a link (aria-label). */
export function describeLink(topo: Topology, link: Topology['links'][number]): string {
  const name = (id: string) => {
    const d = topo.devices.find((x) => x.id === id);
    return d ? deviceLabel(d) : id;
  };
  const kind = LINK_NAMES[link.kind ?? 'ethernet'];
  const label = link.label ? ` (${link.label})` : '';
  return `${kind}${label} from ${name(link.a[0])} ${link.a[1]} to ${name(link.b[0])} ${link.b[1]}`;
}

/** "Describe topology" text alternative generated from the JSON (spec §7.6). */
export function describeTopology(topo: Topology): string[] {
  const devices = topo.devices.map((d) => `${deviceLabel(d)} is a ${TYPE_NAMES[d.type]}.`);
  const links = topo.links.map((l) => `${describeLink(topo, l)}.`);
  const notes = (topo.annotations ?? []).map((a) =>
    typeof a.near === 'string' ? `${a.text} (at ${a.near}).` : `${a.text}.`,
  );
  return [...devices, ...links, ...notes];
}

/** Problems in a topology file (for `content:check`). */
export function checkTopology(topo: Topology): string[] {
  const problems: string[] = [];
  const ids = new Set(topo.devices.map((d) => d.id));
  if (ids.size !== topo.devices.length) problems.push('two devices share an id');
  for (const l of topo.links) {
    for (const [dev, iface] of [l.a, l.b]) {
      if (!ids.has(dev)) problems.push(`link names unknown device "${dev}"`);
      const d = topo.devices.find((x) => x.id === dev);
      if (d && d.type !== 'pc' && d.type !== 'server' && d.type !== 'cloud') {
        if (!parseInterface(iface, d.model))
          problems.push(`"${iface}" on ${dev} is not an interface name`);
      }
    }
  }
  for (const a of topo.annotations ?? []) {
    if (typeof a.near === 'string' && !ids.has(a.near)) {
      problems.push(`annotation "${a.text}" is near unknown device "${a.near}"`);
    }
  }
  return problems;
}
