import { applyFilter, type FilterKeyword, type StoredOutput } from '../diagnose/investigate';
import type { CompiledGrammar } from '../engine/grammar';
import { prompt } from '../engine/modes';
import { createRunner, type SessionLine, type SessionRunner } from '../engine/normalize';
import { resolveLine } from '../engine/resolve';
import type { DeviceModel } from '../engine/types';
import { applyLine } from './apply';
import { deviceView, evaluateCheck, type DeviceView, type StateCheck } from './checks';
import {
  interfaceStatus,
  ospfInterfaces,
  ospfNeighbors,
  type Devices,
  type LabLink,
} from './derive';
import { generatedShow, GENERATED_SHOW } from './show';
import { initialDevice, interfaceOrder, physicalInterfaces } from './state';

/**
 * A running lab (spec §4.4 `config-lab` / `troubleshoot-lab`, §5.7): one CLI session and one
 * simulated device per lab device, cabled as in the topology. Each typed line goes through the
 * engine (prefix resolution, modes, IOS errors), then the handlers change the device. Show
 * commands print outputs generated from the state, or a troubleshoot lab's stored outputs.
 * Pure: no React, no storage.
 */

export interface LabDeviceSpec {
  model: DeviceModel;
  initialConfig: string[];
  outputs?: StoredOutput[];
}

export interface LabSpec {
  devices: Record<string, LabDeviceSpec>;
  links: LabLink[];
}

export interface LabOutput {
  /** Lines IOS prints after the command. */
  lines: string[];
  /** The line was refused (IOS error); `caret` is the `^` column in the typed line. */
  error?: { message: string; caret?: number };
  /** The engine's view of the line (mode before/after, assisted info for the UI). */
  line?: SessionLine;
  /** Console messages that appear on other devices (a link came up on the far end…). */
  elsewhere: Record<string, string[]>;
}

/** A lab's start-up configuration did not run: a content bug, reported by `content:check`. */
export class LabConfigError extends Error {}

/** Where every lab terminal starts: user EXEC, `R1>` (D-P7-02). */
export const LAB_START_MODE = 'user-exec' as const;

/** EXEC commands that only print something (the rest of EXEC is not simulated in labs). */
const EXEC_REPLIES: Record<string, string[]> = {
  'copy running-config startup-config': [
    'Destination filename [startup-config]? ',
    'Building configuration...',
    '[OK]',
  ],
  'write memory': ['Building configuration...', '[OK]'],
};

interface Snapshot {
  links: Map<string, { status: string; protocol: boolean }>;
  neighbors: Map<string, { process: number; rid: string; intf: string }>;
}

export class Lab {
  readonly devices: Devices = {};
  private readonly runners: Record<string, SessionRunner> = {};
  private readonly stored: Record<string, StoredOutput[]> = {};
  /** Devices whose configuration the learner changed (stored outputs are then out of date). */
  readonly changed = new Set<string>();

  readonly spec: LabSpec;
  private readonly grammar: CompiledGrammar;

  constructor(spec: LabSpec, grammar: CompiledGrammar) {
    this.spec = spec;
    this.grammar = grammar;
    for (const [name, d] of Object.entries(spec.devices)) {
      const state = initialDevice(d.model, name);
      this.devices[name] = state;
      this.stored[name] = d.outputs ?? [];
      const runner = createRunner({ hostname: name, mode: 'global' }, { grammar, model: d.model });
      this.runners[name] = runner;
      for (const text of d.initialConfig) {
        const line = runner.run(text);
        if (!line) continue;
        const r = line.error ? undefined : applyLine(state, line);
        const message = line.error?.message ?? r?.error;
        if (message) throw new LabConfigError(`${name}: "${text}": ${message}`);
      }
      runner.reset({ hostname: state.hostname, mode: LAB_START_MODE });
    }
  }

  get links(): LabLink[] {
    return this.spec.links;
  }

  prompt(device: string): string {
    return prompt(this.runners[device]!.state);
  }

  mode(device: string) {
    return this.runners[device]!.state.mode;
  }

  model(device: string): DeviceModel {
    return this.devices[device]!.model;
  }

  /** Run one typed line on a device. */
  run(device: string, text: string): LabOutput {
    const elsewhere: Record<string, string[]> = {};
    const runner = this.runners[device]!;
    const before = this.snapshot();
    const line = runner.run(text);
    if (!line) return { lines: [], elsewhere };
    if (line.error) {
      return {
        lines: [],
        error: { message: line.error.message, caret: line.error.caret },
        line,
        elsewhere,
      };
    }
    const parsed = line.parsed!;
    const exec = parsed.inner ?? (line.navigation ? undefined : parsed);
    if (exec && exec.parts[0]?.text === 'show') {
      return { lines: this.show(device, exec.normalized, exec.filter), line, elsewhere };
    }
    if (line.navigation === 'do' && exec) {
      return { lines: this.execReply(exec.normalized), line, elsewhere };
    }
    if (
      !line.navigation &&
      (line.before.mode === 'priv-exec' || line.before.mode === 'user-exec')
    ) {
      return { lines: this.execReply(parsed.normalized), line, elsewhere };
    }

    const r = applyLine(this.devices[device]!, line);
    if (r.error) return { lines: [], error: { message: r.error }, line, elsewhere };
    if (!line.navigation) this.changed.add(device);
    const lines = [...r.messages];
    this.events(before, this.snapshot(), device, lines, elsewhere);
    return { lines, line, elsewhere };
  }

  private execReply(command: string): string[] {
    const key = command.toLowerCase();
    if (key in EXEC_REPLIES) return EXEC_REPLIES[key]!;
    if (/^(configure terminal|enable|disable)$/.test(key)) return [];
    return [`NetDrill: "${command}" is not simulated in labs.`];
  }

  /** Output of a show command: generated from the state, else a stored output. */
  show(
    device: string,
    normalized: string,
    filter?: { keyword: string; pattern: string },
  ): string[] {
    const head = filter ? normalized.slice(0, normalized.lastIndexOf(' | ')) : normalized;
    const want = head.toLowerCase();
    let lines = generatedShow(want, this.devices, this.links, device);
    let stale = false;
    if (!lines) {
      const model = this.model(device);
      const stored = this.stored[device]!.find((o) => {
        const r = resolveLine(o.command, { grammar: this.grammar, mode: 'priv-exec', model });
        return r.ok && r.normalized.toLowerCase() === want;
      });
      if (stored) {
        lines = stored.lines;
        stale = this.changed.has(device);
      }
    }
    if (!lines) {
      return [
        'NetDrill: this lab has no output for that command. Try:',
        ...this.availableShows(device).map((c) => `  ${c}`),
      ];
    }
    const out = filter
      ? applyFilter(lines, filter.keyword as FilterKeyword, filter.pattern)
      : [...lines];
    if (stale) out.push('', 'NetDrill: this output was saved before your changes.');
    return out;
  }

  /** Show commands that give an output on this device. */
  availableShows(device: string): string[] {
    const generated = GENERATED_SHOW.filter(
      (c) => generatedShow(c, this.devices, this.links, device) !== undefined,
    );
    return [...generated, ...this.stored[device]!.map((o) => o.command)];
  }

  private snapshot(): Snapshot {
    const links = new Map<string, { status: string; protocol: boolean }>();
    const neighbors = new Map<string, { process: number; rid: string; intf: string }>();
    for (const [name, state] of Object.entries(this.devices)) {
      for (const intf of physicalInterfaces(state.model)) {
        const s = interfaceStatus(this.devices, this.links, name, intf);
        links.set(`${name}|${intf}`, s);
      }
      const mine = ospfInterfaces(state);
      for (const n of ospfNeighbors(this.devices, this.links, name)) {
        if (!n.full) continue;
        neighbors.set(`${name}|${n.intf}|${n.routerId}`, {
          process: mine[n.intf]!.process,
          rid: n.routerId,
          intf: n.intf,
        });
      }
    }
    return { links, neighbors };
  }

  /** Console messages for links that changed state and OSPF adjacencies that came or went. */
  private events(
    before: Snapshot,
    after: Snapshot,
    device: string,
    here: string[],
    elsewhere: Record<string, string[]>,
  ) {
    const out = (d: string) => (d === device ? here : (elsewhere[d] ??= []));
    for (const [key, now] of after.links) {
      const was = before.links.get(key)!;
      if (was.status === now.status && was.protocol === now.protocol) continue;
      const [d, intf] = key.split('|') as [string, string];
      const log = out(d);
      if (was.status !== now.status) {
        log.push(`%LINK-5-CHANGED: Interface ${intf}, changed state to ${now.status}`);
      }
      if (was.protocol !== now.protocol) {
        log.push(
          `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${intf}, changed state to ${now.protocol ? 'up' : 'down'}`,
        );
      }
    }
    for (const [key, n] of after.neighbors) {
      if (before.neighbors.has(key)) continue;
      out(key.split('|')[0]!).push(
        `%OSPF-5-ADJCHG: Process ${n.process}, Nbr ${n.rid} on ${n.intf} from LOADING to FULL, Loading Done`,
      );
    }
    for (const [key, n] of before.neighbors) {
      if (after.neighbors.has(key)) continue;
      const d = key.split('|')[0]!;
      const reason = d === device ? 'Interface down or detached' : 'Dead timer expired';
      out(d).push(
        `%OSPF-5-ADJCHG: Process ${n.process}, Nbr ${n.rid} on ${n.intf} from FULL to DOWN, Neighbor Down: ${reason}`,
      );
    }
  }

  /** Every device's view, for the checks. */
  views(): Record<string, DeviceView> {
    return Object.fromEntries(
      Object.keys(this.devices).map((d) => [d, deviceView(this.devices, this.links, d)]),
    );
  }

  /** Run lab checks against the current state. */
  check(checks: StateCheck[]): boolean[] {
    const views = this.views();
    return checks.map((c) => evaluateCheck(c, views));
  }

  /** Interfaces of a device in display order (for menus). */
  interfaces(device: string): string[] {
    return interfaceOrder(this.devices[device]!);
  }
}

export interface LabTask {
  id: string;
  checks: StateCheck[];
}

/** Replay typed lines (per device, in order) on a fresh lab. Lines IOS refuses change nothing. */
export function replayLab(
  spec: LabSpec,
  grammar: CompiledGrammar,
  typed: Record<string, string[]>,
): Lab {
  const lab = new Lab(spec, grammar);
  for (const [device, lines] of Object.entries(typed)) {
    if (!lab.devices[device]) continue;
    for (const text of lines) lab.run(device, text);
  }
  return lab;
}

/** Pass or fail per task: a task passes when all of its checks hold. */
export function taskResults(lab: Lab, tasks: LabTask[]): Record<string, boolean> {
  const views = lab.views();
  return Object.fromEntries(
    tasks.map((t) => [t.id, t.checks.every((c) => evaluateCheck(c, views))]),
  );
}
