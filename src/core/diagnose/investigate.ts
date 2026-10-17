import type { CompiledGrammar } from '../engine/grammar';
import { resolveLine } from '../engine/resolve';
import type { DeviceModel } from '../engine/types';

/**
 * Show commands on stored outputs (spec §4.4 `investigate`, §5.8). The learner types a show
 * command on a device; abbreviations go through the engine, so `sh ip int br` finds the output
 * stored as `show ip interface brief`, and output filters (`| include …`) run on its lines.
 * Pure: no React, no storage.
 */

export interface StoredOutput {
  command: string;
  lines: string[];
}

export interface InvestigateDevice {
  model: DeviceModel;
  outputs: StoredOutput[];
}

export type ShowResult =
  /** The command's stored output, filtered when the line has `| include …`. */
  | { kind: 'output'; command: string; lines: string[] }
  /** IOS-style error for a line the engine rejects; `caret` is the `^` column in the line. */
  | { kind: 'error'; message: string; caret?: number }
  /** A valid command that this scenario has no output for (spec §4.4). */
  | { kind: 'no-output'; command: string; available: string[] }
  /** A valid command that is not a show command: the scenario is read-only. */
  | { kind: 'read-only'; command: string };

export interface ShowOptions {
  grammar: CompiledGrammar;
}

export type FilterKeyword = 'include' | 'exclude' | 'begin' | 'section';

/**
 * IOS regular expressions are close to JavaScript's for CCNA use (spec §5.8). A pattern that
 * JavaScript cannot compile is matched as plain text, so a stray `(` never breaks the screen.
 */
export function filterRegex(pattern: string): RegExp {
  try {
    return new RegExp(pattern);
  } catch {
    return new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  }
}

/** Apply an output filter (spec §5.8) to stored output lines. */
export function applyFilter(lines: string[], keyword: FilterKeyword, pattern: string): string[] {
  const re = filterRegex(pattern);
  switch (keyword) {
    case 'include':
      return lines.filter((l) => re.test(l));
    case 'exclude':
      return lines.filter((l) => !re.test(l));
    case 'begin': {
      const at = lines.findIndex((l) => re.test(l));
      return at === -1 ? [] : lines.slice(at);
    }
    case 'section': {
      // Top-level lines that match, each with the indented lines under it.
      const out: string[] = [];
      let keep = false;
      for (const line of lines) {
        const child = /^\s/.test(line) && line.trim() !== '';
        if (!child) keep = re.test(line);
        if (keep) out.push(line);
      }
      return out;
    }
  }
}

/** Normalised form of a show command (full keywords, canonical interface names), lower case. */
function normalizeShow(command: string, model: DeviceModel, opts: ShowOptions): string | undefined {
  const r = resolveLine(command, { grammar: opts.grammar, mode: 'priv-exec', model });
  return r.ok ? r.normalized.toLowerCase() : undefined;
}

/** Run one typed line on a device of an investigate scenario. */
export function runShow(input: string, device: InvestigateDevice, opts: ShowOptions): ShowResult {
  const line = input.trim();
  const r = resolveLine(line, { grammar: opts.grammar, mode: 'priv-exec', model: device.model });
  if (!r.ok) return { kind: 'error', message: r.message, caret: r.caret };
  const head = r.filter ? r.normalized.slice(0, r.normalized.lastIndexOf(' | ')) : r.normalized;
  if (r.parts[0]?.text !== 'show') return { kind: 'read-only', command: head };
  const want = head.toLowerCase();
  const stored = device.outputs.find((o) => normalizeShow(o.command, device.model, opts) === want);
  if (!stored) {
    return { kind: 'no-output', command: head, available: device.outputs.map((o) => o.command) };
  }
  const lines = r.filter
    ? applyFilter(stored.lines, r.filter.keyword as FilterKeyword, r.filter.pattern)
    : stored.lines;
  return { kind: 'output', command: r.normalized, lines };
}

/**
 * Problems with a scenario's stored commands (for `content:check`): every stored command must
 * be a show command the engine accepts on that model, and no two may normalise to the same.
 */
export function checkOutputs(device: InvestigateDevice, opts: ShowOptions): string[] {
  const problems: string[] = [];
  const seen = new Map<string, string>();
  for (const o of device.outputs) {
    const r = resolveLine(o.command, {
      grammar: opts.grammar,
      mode: 'priv-exec',
      model: device.model,
    });
    if (!r.ok) {
      problems.push(`"${o.command}" does not parse: ${r.message}`);
      continue;
    }
    if (r.parts[0]?.text !== 'show' || r.filter) {
      problems.push(`"${o.command}" must be a plain show command`);
      continue;
    }
    const key = r.normalized.toLowerCase();
    if (seen.has(key)) problems.push(`"${o.command}" is the same command as "${seen.get(key)}"`);
    seen.set(key, o.command);
  }
  return problems;
}
