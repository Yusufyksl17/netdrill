import { MODEL_INTERFACES } from '../engine/interfaces';
import type { DeviceModel } from '../engine/types';

/**
 * The simulated device (spec §5.7). Handlers in `apply.ts` change it; lab checks read it.
 * Interface keys are canonical names, e.g. `GigabitEthernet0/0.10`. Pure data: it can be
 * copied with `structuredClone` and compared as JSON.
 */

export type SwitchportMode = 'access' | 'trunk' | 'dynamic auto' | 'dynamic desirable';

export interface SwitchportState {
  /** False after `no switchport` (a routed port on a 3560/3650). */
  enabled: boolean;
  mode: SwitchportMode;
  accessVlan: number;
  voiceVlan?: number;
  trunk: {
    encapsulation: 'dot1q' | 'isl' | 'negotiate';
    nativeVlan: number;
    /** `all`, or the allowed VLANs sorted. */
    allowed: 'all' | number[];
    nonegotiate: boolean;
  };
}

export interface InterfaceState {
  shutdown: boolean;
  description?: string;
  ipv4: { address: string; mask: string }[];
  switchport?: SwitchportState;
  /** Router subinterfaces. */
  dot1q?: { vlan: number; native: boolean };
  channelGroup?: { id: number; mode: 'active' | 'passive' | 'desirable' | 'auto' | 'on' };
  ospf?: {
    process?: number;
    area?: number;
    cost?: number;
    priority?: number;
    networkType?: 'broadcast' | 'point-to-point';
    hello?: number;
    dead?: number;
  };
}

export interface StaticRoute {
  prefix: string;
  mask: string;
  nextHop?: string;
  exitIf?: string;
  ad?: number;
}

export interface OspfProcess {
  routerId?: string;
  networks: { addr: string; wildcard: string; area: number }[];
  /** Passive interfaces named with `passive-interface X` (used when passiveDefault is off). */
  passive: string[];
  passiveDefault: boolean;
  /** Interfaces named with `no passive-interface X` (used when passiveDefault is on). */
  notPassive: string[];
  refBwMbps?: number;
  defaultInfoOriginate?: boolean;
  maximumPaths?: number;
}

export interface DeviceState {
  hostname: string;
  model: DeviceModel;
  ipRouting: boolean;
  vlans: Record<number, { name: string }>;
  interfaces: Record<string, InterfaceState>;
  staticRoutes: StaticRoute[];
  ospf: Record<number, OspfProcess>;
  defaultGateway?: string;
}

export function isSwitch(model: DeviceModel): boolean {
  return model === 'c2960' || model === 'c3560' || model === 'c3650';
}

export function isRouter(model: DeviceModel): boolean {
  return model === 'isr2911' || model === 'isr4321';
}

/** Default VLAN name IOS gives a new VLAN: `VLAN0010`. */
export function defaultVlanName(id: number): string {
  return `VLAN${String(id).padStart(4, '0')}`;
}

/** Physical interfaces of a model, in IOS order. */
export function physicalInterfaces(model: DeviceModel): string[] {
  const out: string[] = [];
  for (const [type, ranges] of Object.entries(MODEL_INTERFACES[model].physical)) {
    for (const r of ranges ?? []) {
      for (let n = r.first; n <= r.last; n++) out.push(`${type}${[...r.prefix, n].join('/')}`);
    }
  }
  return out;
}

export function defaultSwitchport(model: DeviceModel): SwitchportState {
  return {
    enabled: true,
    // Spec §5.7: switch ports start in dynamic auto, VLAN 1. The 3560 negotiates its trunk
    // encapsulation; the 2960 and 3650 only do 802.1Q (App. C.3).
    mode: 'dynamic auto',
    accessVlan: 1,
    trunk: {
      encapsulation: model === 'c3560' ? 'negotiate' : 'dot1q',
      nativeVlan: 1,
      allowed: 'all',
      nonegotiate: false,
    },
  };
}

/** A device as it comes out of the box (spec §5.7 "defaults per model"). */
export function initialDevice(model: DeviceModel, hostname?: string): DeviceState {
  const sw = isSwitch(model);
  const interfaces: Record<string, InterfaceState> = {};
  for (const name of physicalInterfaces(model)) {
    // Router interfaces start shut; switch ports start up.
    interfaces[name] = sw
      ? { shutdown: false, ipv4: [], switchport: defaultSwitchport(model) }
      : { shutdown: true, ipv4: [] };
  }
  // The management SVI exists on every switch and starts shut.
  if (sw) interfaces.Vlan1 = { shutdown: true, ipv4: [] };
  return {
    hostname: hostname ?? (sw ? 'Switch' : 'Router'),
    model,
    ipRouting: !sw,
    vlans: sw ? { 1: { name: 'default' } } : {},
    interfaces,
    staticRoutes: [],
    ospf: {},
  };
}

/** Interfaces in IOS display order: physical in model order, then logical ones. */
export function interfaceOrder(state: DeviceState): string[] {
  const physical = physicalInterfaces(state.model);
  const rank = (name: string) => {
    const base = name.split('.')[0]!;
    const i = physical.indexOf(base);
    return i >= 0 ? i : physical.length;
  };
  const num = (name: string) => name.match(/\d+/g)?.map(Number) ?? [];
  return Object.keys(state.interfaces).sort((a, b) => {
    const d = rank(a) - rank(b);
    if (d !== 0) return d;
    const ta = a.replace(/[\d/.]+$/, '');
    const tb = b.replace(/[\d/.]+$/, '');
    if (ta !== tb) return ta < tb ? -1 : 1;
    const na = num(a);
    const nb = num(b);
    for (let i = 0; i < Math.max(na.length, nb.length); i++) {
      const x = (na[i] ?? -1) - (nb[i] ?? -1);
      if (x !== 0) return x;
    }
    return 0;
  });
}
