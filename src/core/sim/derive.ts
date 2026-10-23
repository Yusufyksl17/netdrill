import { ipv4ToNumber } from '../engine/values';
import { maskToPrefix, networkOf, vlanListValues } from './apply';
import { interfaceOrder, isSwitch, type DeviceState, type InterfaceState } from './state';

/**
 * What the configuration means once the devices are cabled together: which links are up, which
 * ports trunk, where OSPF runs and which routers become neighbors. Lab checks and the generated
 * show outputs read this, so a lab accepts any configuration that has the same effect.
 */

export interface LabLink {
  a: [string, string];
  b: [string, string];
}

export type Devices = Record<string, DeviceState>;

export interface Peer {
  device: string;
  intf: string;
}

/** The other end of the cable plugged into `device` `intf`. */
export function peerOf(links: LabLink[], device: string, intf: string): Peer | undefined {
  for (const l of links) {
    if (l.a[0] === device && l.a[1] === intf) return { device: l.b[0], intf: l.b[1] };
    if (l.b[0] === device && l.b[1] === intf) return { device: l.a[0], intf: l.a[1] };
  }
  return undefined;
}

export interface LinkStatus {
  /** `up`, `down` or `administratively down` (show ip interface brief "Status"). */
  status: 'up' | 'down' | 'administratively down';
  /** Line protocol. */
  protocol: boolean;
}

/** Status of a physical port: up when both ends are not shut. A PC at the far end is always on. */
function physicalStatus(
  devices: Devices,
  links: LabLink[],
  device: string,
  intf: string,
): LinkStatus {
  const own = devices[device]!.interfaces[intf];
  if (!own || own.shutdown) return { status: 'administratively down', protocol: false };
  const peer = peerOf(links, device, intf);
  if (!peer) return { status: 'down', protocol: false };
  const far = devices[peer.device];
  if (far && far.interfaces[peer.intf]?.shutdown !== false)
    return { status: 'down', protocol: false };
  return { status: 'up', protocol: true };
}

export function interfaceStatus(
  devices: Devices,
  links: LabLink[],
  device: string,
  intf: string,
): LinkStatus {
  const state = devices[device]!;
  const own = state.interfaces[intf];
  if (!own || own.shutdown) return { status: 'administratively down', protocol: false };
  if (intf.startsWith('Loopback')) return { status: 'up', protocol: true };
  if (intf.includes('.')) {
    const parent = physicalStatus(devices, links, device, intf.split('.')[0]!);
    return parent.status === 'up'
      ? { status: 'up', protocol: true }
      : { status: 'down', protocol: false };
  }
  if (intf.startsWith('Vlan')) {
    // An SVI is up/up when its VLAN exists and some port carrying the VLAN is up.
    const vlan = Number(intf.slice(4));
    const carried =
      state.vlans[vlan] !== undefined &&
      Object.keys(state.interfaces).some((p) => {
        if (p.startsWith('Vlan')) return false;
        if (!physicalStatus(devices, links, device, p).protocol) return false;
        const sw = state.interfaces[p]!.switchport;
        if (!sw?.enabled) return false;
        if (trunkOperational(devices, links, device, p)) return allowedVlans(sw).includes(vlan);
        return sw.accessVlan === vlan;
      });
    return carried ? { status: 'up', protocol: true } : { status: 'down', protocol: false };
  }
  return physicalStatus(devices, links, device, intf);
}

/** Allowed VLANs of a trunk port, expanded. */
export function allowedVlans(sw: NonNullable<InterfaceState['switchport']>): number[] {
  return sw.trunk.allowed === 'all'
    ? Array.from({ length: 4094 }, (_, i) => i + 1)
    : sw.trunk.allowed;
}

/**
 * True when the port trunks: `switchport mode trunk`, or a dynamic port whose neighbor asks for
 * a trunk with DTP (desirable ↔ auto/desirable/trunk, auto ↔ desirable/trunk). Routers and PCs
 * speak no DTP, and `switchport nonegotiate` stops it.
 */
export function trunkOperational(
  devices: Devices,
  links: LabLink[],
  device: string,
  intf: string,
): boolean {
  const sw = devices[device]!.interfaces[intf]?.switchport;
  if (!sw?.enabled) return false;
  if (sw.mode === 'trunk') return true;
  if (sw.mode === 'access') return false;
  const peer = peerOf(links, device, intf);
  const far = peer && devices[peer.device]?.interfaces[peer.intf]?.switchport;
  if (!far?.enabled || far.mode === 'access') return false;
  if (far.mode === 'trunk') return !far.trunk.nonegotiate;
  return sw.mode === 'dynamic desirable' || far.mode === 'dynamic desirable';
}

// ---------- OSPF ----------

export interface OspfInterface {
  process: number;
  area: number;
  passive: boolean;
  /** Interface IPv4 address and mask (OSPF needs one). */
  address: string;
  mask: string;
}

function wildcardMatch(address: string, net: string, wildcard: string): boolean {
  const a = BigInt(ipv4ToNumber(address) ?? 0);
  const n = BigInt(ipv4ToNumber(net) ?? 0);
  const keep = ~BigInt(ipv4ToNumber(wildcard) ?? 0) & 0xffffffffn;
  return (a & keep) === (n & keep);
}

/**
 * Interfaces where OSPF runs: `ip ospf <process> area <area>` on the interface, else the most
 * specific `network` statement that matches the interface's primary address.
 */
export function ospfInterfaces(state: DeviceState): Record<string, OspfInterface> {
  const out: Record<string, OspfInterface> = {};
  for (const [name, intf] of Object.entries(state.interfaces)) {
    const ip = intf.ipv4[0];
    if (!ip) continue;
    let process: number | undefined;
    let area: number | undefined;
    if (intf.ospf?.process !== undefined && state.ospf[intf.ospf.process]) {
      process = intf.ospf.process;
      area = intf.ospf.area;
    } else {
      let best = -1;
      for (const [id, p] of Object.entries(state.ospf)) {
        for (const n of p.networks) {
          const specificity = 32 - maskToPrefix(n.wildcard);
          if (wildcardMatch(ip.address, n.addr, n.wildcard) && specificity > best) {
            best = specificity;
            process = Number(id);
            area = n.area;
          }
        }
      }
    }
    if (process === undefined || area === undefined) continue;
    const p = state.ospf[process]!;
    const passive = p.passiveDefault ? !p.notPassive.includes(name) : p.passive.includes(name);
    out[name] = { process, area, passive, address: ip.address, mask: ip.mask };
  }
  return out;
}

function highest(addresses: string[]): string | undefined {
  return addresses.sort((a, b) => (ipv4ToNumber(b) ?? 0) - (ipv4ToNumber(a) ?? 0))[0];
}

/**
 * The router ID (spec App. A.15): `router-id`, else the highest loopback address, else the
 * highest address of an interface that is up. NetDrill applies a new router ID at once; real
 * IOS keeps the old one until `clear ip ospf process` or a reload (D-P7-05).
 */
export function ospfRouterId(
  devices: Devices,
  links: LabLink[],
  device: string,
  process: number,
): string | undefined {
  const state = devices[device]!;
  const p = state.ospf[process];
  if (!p) return undefined;
  if (p.routerId) return p.routerId;
  const up = (name: string) => interfaceStatus(devices, links, device, name).protocol;
  const loopbacks = Object.entries(state.interfaces)
    .filter(([n, i]) => n.startsWith('Loopback') && !i.shutdown && i.ipv4[0])
    .map(([, i]) => i.ipv4[0]!.address);
  if (loopbacks.length > 0) return highest(loopbacks);
  const others = Object.entries(state.interfaces)
    .filter(([n, i]) => i.ipv4[0] && up(n))
    .map(([, i]) => i.ipv4[0]!.address);
  return highest(others);
}

function timers(intf: InterfaceState): { hello: number; dead: number } {
  const hello = intf.ospf?.hello ?? 10;
  return { hello, dead: intf.ospf?.dead ?? hello * 4 };
}

export interface OspfNeighbor {
  /** Neighbor device name in the lab. */
  device: string;
  routerId: string;
  priority: number;
  /** `FULL/DR`, `FULL/BDR`, `FULL/DROTHER`, `FULL/  -` or `2WAY/DROTHER`. */
  state: string;
  address: string;
  /** Local interface. */
  intf: string;
  /** Neighbor's interface. */
  peerIntf: string;
  full: boolean;
}

/** OSPF neighbors of a device over its cabled links (single area, no virtual links). */
export function ospfNeighbors(devices: Devices, links: LabLink[], device: string): OspfNeighbor[] {
  const out: OspfNeighbor[] = [];
  const mine = ospfInterfaces(devices[device]!);
  for (const name of interfaceOrder(devices[device]!)) {
    const local = mine[name];
    if (!local || local.passive) continue;
    // Adjacencies form over cabled routed interfaces (not router-on-a-stick subinterfaces).
    if (name.includes('.')) continue;
    const peer = peerOf(links, device, name);
    if (!peer || !devices[peer.device]) continue;
    const far = ospfInterfaces(devices[peer.device]!)[peer.intf];
    if (!far || far.passive) continue;
    if (!interfaceStatus(devices, links, device, name).protocol) continue;
    if (!interfaceStatus(devices, links, peer.device, peer.intf).protocol) continue;
    if (far.area !== local.area) continue;
    if (far.mask !== local.mask) continue;
    if (networkOf(far.address, far.mask) !== networkOf(local.address, local.mask)) continue;
    const a = devices[device]!.interfaces[name]!;
    const b = devices[peer.device]!.interfaces[peer.intf]!;
    const ta = timers(a);
    const tb = timers(b);
    if (ta.hello !== tb.hello || ta.dead !== tb.dead) continue;
    const ridA = ospfRouterId(devices, links, device, local.process);
    const ridB = ospfRouterId(devices, links, peer.device, far.process);
    if (!ridA || !ridB || ridA === ridB) continue;

    const p2p =
      a.ospf?.networkType === 'point-to-point' && b.ospf?.networkType === 'point-to-point';
    const priA = a.ospf?.priority ?? 1;
    const priB = b.ospf?.priority ?? 1;
    let role = '  -';
    let full = true;
    if (!p2p) {
      // Two routers on the segment: the higher priority (then router ID) is DR, the other BDR.
      const farWins =
        priB > priA || (priB === priA && (ipv4ToNumber(ridB) ?? 0) > (ipv4ToNumber(ridA) ?? 0));
      if (priA === 0 && priB === 0) {
        role = 'DROTHER';
        full = false;
      } else if (priB === 0) role = 'DROTHER';
      else if (priA === 0) role = 'DR';
      else role = farWins ? 'DR' : 'BDR';
    }
    out.push({
      device: peer.device,
      routerId: ridB,
      priority: priB,
      state: `${full ? 'FULL' : '2WAY'}/${role}`,
      address: far.address,
      intf: name,
      peerIntf: peer.intf,
      full,
    });
  }
  return out;
}

// ---------- Switch views ----------

/** Access ports per VLAN as `show vlan brief` lists them (trunks are not listed). */
export function vlanPorts(
  devices: Devices,
  links: LabLink[],
  device: string,
): Record<number, string[]> {
  const state = devices[device]!;
  const out: Record<number, string[]> = {};
  if (!isSwitch(state.model)) return out;
  for (const name of interfaceOrder(state)) {
    const sw = state.interfaces[name]!.switchport;
    if (!sw?.enabled || name.startsWith('Vlan') || name.startsWith('Port-channel')) continue;
    if (trunkOperational(devices, links, device, name)) continue;
    (out[sw.accessVlan] ??= []).push(name);
  }
  return out;
}

export { vlanListValues };
