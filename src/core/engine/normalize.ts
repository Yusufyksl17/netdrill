import type { CompiledGrammar } from './grammar';
import { interfaceRangeMembers } from './interfaces';
import { ALL_MODES, isRouterMode, isSubConfigMode, MODES, stripPrompt } from './modes';
import { detectLineMisconceptions } from './misconceptions';
import { IOS_MESSAGES, resolveLine, type LineError, type ParsedLine } from './resolve';
import { splitLines } from './tokenize';
import type { CliState, DeviceModel, ErrorClass, IosMode } from './types';

/**
 * The full pipeline (spec §5.2): raw input → lines → per-line parse in the current mode →
 * mode transitions. This is the mode tracker of spec §5.4.
 */

export interface SessionOptions {
  grammar: CompiledGrammar;
  model?: DeviceModel;
}

export interface SessionLineError {
  errorClass: ErrorClass;
  message: string;
  /** The line as typed, for showing the `^` marker under it. */
  echo?: string;
  caret?: number;
  /** For wrong-mode: the mode where this command is valid. */
  correctMode?: IosMode;
}

export interface SessionLine {
  /** The line as typed (pasted prompt removed). */
  text: string;
  /** State before the line ran. */
  before: CliState;
  /** State after the line ran (unchanged when the line failed). */
  after: CliState;
  parsed?: ParsedLine;
  error?: SessionLineError;
  /** Navigation line: exit, end, Ctrl+Z, or `do …`. */
  navigation?: 'exit' | 'end' | 'do';
  /** Set when a sub-mode fell back to global configuration (e.g. `interface …` from config-if). */
  viaGlobal?: boolean;
  misconceptionIds: string[];
}

export interface SessionResult {
  lines: SessionLine[];
  final: CliState;
}

/** Per-session device facts the parser needs between lines (e.g. 3560 trunk encapsulation). */
interface SessionMemory {
  /** Trunk encapsulation per interface (3560). Unset means the default, `negotiate`. */
  trunkEncapsulation: Map<string, string>;
  /** Subinterfaces that have `encapsulation dot1q` (needed before `ip address`). */
  subifEncapsulation: Set<string>;
}

/** Memory key for the interface the session started in when no name is known. */
const CURRENT_INTERFACE = '';

const CLASS_OF: Record<LineError['kind'], ErrorClass> = {
  invalid: 'syntax',
  ambiguous: 'ambiguous',
  incomplete: 'incomplete',
  'unknown-command': 'syntax',
  'not-supported': 'not-supported',
  rejected: 'wrong-command',
};

/** Order in which other modes are tried when explaining a wrong-mode command. */
const MODE_PREFERENCE: IosMode[] = [
  'global',
  'priv-exec',
  'user-exec',
  'config-if',
  'config-vlan',
  'config-router',
  'config-router-ospf',
  'config-router-rip',
  'config-router-eigrp',
  'config-line',
  'config-subif',
  'config-if-range',
  ...ALL_MODES,
];

const TRUNK_ENCAP_REJECTED =
  'Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.';

/** Switches only take bridge priorities in steps of 4096 (spec App. A.5, V-141). */
const STP_PRIORITY_STEP =
  '% Bridge Priority must be in increments of 4096.\n% Allowed values are:\n  0     4096  8192  12288 16384 20480 24576 28672\n  32768 36864 40960 45056 49152 53248 57344 61440';

const SUBIF_IP_REJECTED =
  '% Configuring IP routing on a LAN subinterface is only allowed if that subinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q, or ISL vLAN.';

/** Interfaces a config-if line applies to: every member in interface range mode (spec App. E). */
function interfacesOf(state: CliState, model?: DeviceModel): string[] {
  if (!state.context) return [CURRENT_INTERFACE];
  if (state.mode === 'config-if-range') {
    return interfaceRangeMembers(state.context, model) ?? [state.context];
  }
  return [state.context];
}

function defaultHostname(model?: DeviceModel): string {
  return model?.startsWith('c') ? 'Switch' : 'Router';
}

function toError(text: string, e: LineError): SessionLineError {
  return {
    errorClass: CLASS_OF[e.kind],
    message: e.message,
    echo: e.caret !== undefined ? text : undefined,
    caret: e.caret,
  };
}

/** Mode and context after a successful line. */
function transition(
  state: CliState,
  parsed: ParsedLine,
  memory: SessionMemory,
  model?: DeviceModel,
): { state: CliState; error?: SessionLineError; navigation?: SessionLine['navigation'] } {
  const { signature, nav } = parsed.signature;

  if (nav === 'exit') {
    return {
      state: { ...state, mode: MODES[state.mode].parent ?? state.mode, context: undefined },
      navigation: 'exit',
    };
  }
  if (nav === 'end')
    return { state: { ...state, mode: 'priv-exec', context: undefined }, navigation: 'end' };
  if (nav === 'do') return { state, navigation: 'do' };

  const words = parsed.parts;
  const negated = parsed.negated;
  /** Text of the i-th part after an optional leading `no`. */
  const kw = (i: number) => (negated ? words[i + 1] : words[i])?.text;

  // hostname changes the prompt immediately (spec App. A.1); `no hostname` restores the default.
  if (kw(0) === 'hostname') {
    const hostname = negated ? defaultHostname(model) : kw(1);
    if (hostname) return { state: { ...state, hostname } };
  }

  // 3560-class switches: trunk encapsulation must be set before `switchport mode trunk`.
  if (kw(0) === 'switchport' && kw(1) === 'trunk' && kw(2) === 'encapsulation') {
    for (const name of interfacesOf(state, model)) {
      if (negated) memory.trunkEncapsulation.delete(name);
      else memory.trunkEncapsulation.set(name, kw(3) ?? 'negotiate');
    }
  }
  if (signature.rule === 'trunk-encapsulation-required' && !negated && model === 'c3560') {
    const unset = interfacesOf(state, model).some((name) => {
      const encap = memory.trunkEncapsulation.get(name);
      return encap === undefined || encap === 'negotiate';
    });
    if (unset)
      return { state, error: { errorClass: 'wrong-order', message: TRUNK_ENCAP_REJECTED } };
  }

  // Router subinterfaces: `encapsulation dot1q` must come before `ip address` (spec App. E).
  const subif = state.context ?? CURRENT_INTERFACE;
  if (state.mode === 'config-subif' && kw(0) === 'encapsulation') {
    if (negated) memory.subifEncapsulation.delete(subif);
    else memory.subifEncapsulation.add(subif);
  }
  if (signature.rule === 'subif-encapsulation-required' && !negated) {
    if (!memory.subifEncapsulation.has(subif)) {
      return { state, error: { errorClass: 'wrong-order', message: SUBIF_IP_REJECTED } };
    }
  }

  if (signature.rule === 'stp-priority-step' && !negated) {
    const value = Number(words.at(-1)?.text);
    if (Number.isInteger(value) && value % 4096 !== 0) {
      return { state, error: { errorClass: 'wrong-value', message: STP_PRIORITY_STEP } };
    }
  }

  if (signature.enters && !parsed.negated) {
    const arg = words.find((w) => w.kind === 'arg');
    let mode = signature.enters;
    if (mode === 'config-if' && arg?.text.includes('.')) mode = 'config-subif';
    return { state: { ...state, mode, context: arg?.text } };
  }
  return { state };
}

/**
 * Find another mode where this line is valid, for a wrong-mode explanation. A subinterface is
 * still an interface, so interface commands are not "wrong mode" there; they are simply not
 * valid (or not simulated) on a subinterface. The same goes for the routing protocols.
 */
function findOtherMode(text: string, from: IosMode, opts: SessionOptions): IosMode | undefined {
  for (const mode of new Set(MODE_PREFERENCE)) {
    if (mode === from) continue;
    if (from === 'config-subif' && (mode === 'config-if' || mode === 'config-if-range')) continue;
    // Another protocol's router command is not "wrong mode": IOS rejects it as invalid input
    // (D-P7-01). The misconception detector names the protocol mix-up instead.
    if (isRouterMode(from) && isRouterMode(mode)) continue;
    const r = resolveLine(text, { grammar: opts.grammar, model: opts.model, mode });
    if (r.ok && !r.signature.nav) return mode;
  }
  return undefined;
}

function wrongModeMessage(parsed: ParsedLine, correct: IosMode, current: IosMode): string {
  // Name the command by its leading keywords, e.g. "ip route" or "network" (not "network area").
  const firstArg = parsed.parts.findIndex((p) => p.kind === 'arg');
  const head = parsed.parts
    .slice(0, firstArg < 0 ? undefined : firstArg)
    .slice(0, 2)
    .map((p) => p.text)
    .join(' ');
  const where =
    correct === 'priv-exec' || correct === 'user-exec'
      ? `an EXEC command (${MODES[correct].name})`
      : `a command for ${MODES[correct].name}`;
  const hint =
    correct === 'priv-exec' && current !== 'priv-exec' && current !== 'user-exec'
      ? ` Use "do ${parsed.normalized}" or leave configuration mode with "end" first.`
      : '';
  return `"${head}" is ${where}; you are in ${MODES[current].name}.${hint}`;
}

function runLine(
  text: string,
  state: CliState,
  memory: SessionMemory,
  opts: SessionOptions,
): Omit<SessionLine, 'misconceptionIds'> {
  const base = { grammar: opts.grammar, model: opts.model };
  if (/^(\^z|ctrl\+z)$/i.test(text) && state.mode !== 'priv-exec' && state.mode !== 'user-exec') {
    // Ctrl+Z is the same as `end` (spec App. A.1).
    const end = resolveLine('end', { ...base, mode: state.mode });
    return {
      text,
      before: state,
      after: { ...state, mode: 'priv-exec', context: undefined },
      parsed: end.ok ? end : undefined,
      navigation: 'end',
    };
  }

  const r = resolveLine(text, { ...base, mode: state.mode });
  if (r.ok) {
    const t = transition(state, r, memory, opts.model);
    if (t.error) return { text, before: state, after: state, parsed: r, error: t.error };
    return { text, before: state, after: t.state, parsed: r, navigation: t.navigation };
  }

  // IOS lets any configuration sub-mode jump straight to another one (spec §5.4).
  if (isSubConfigMode(state.mode)) {
    const g = resolveLine(text, { ...base, mode: 'global' });
    if (g.ok && g.signature.signature.enters && !g.negated) {
      const t = transition({ ...state, mode: 'global' }, g, memory, opts.model);
      if (!t.error) return { text, before: state, after: t.state, parsed: g, viaGlobal: true };
    }
  }

  // A real keyword of this mode that NetDrill does not model yet is never "wrong mode".
  if (r.kind === 'not-supported') {
    return { text, before: state, after: state, error: toError(text, r) };
  }

  const other = findOtherMode(text, state.mode, opts);
  if (other) {
    const parsedElsewhere = resolveLine(text, { ...base, mode: other });
    if (parsedElsewhere.ok) {
      return {
        text,
        before: state,
        after: state,
        parsed: parsedElsewhere,
        error: {
          errorClass: 'wrong-mode',
          message: wrongModeMessage(parsedElsewhere, other, state.mode),
          correctMode: other,
        },
      };
    }
  }
  return { text, before: state, after: state, error: toError(text, r) };
}

/** A CLI session that runs one line at a time and keeps its state (the lab terminals). */
export interface SessionRunner {
  readonly state: CliState;
  /** Run one typed line. Returns undefined for a blank line. */
  run(text: string): SessionLine | undefined;
  /** Move to a state without running a line (e.g. the end of a lab's start-up config). */
  reset(state: CliState): void;
}

export function createRunner(start: CliState, opts: SessionOptions): SessionRunner {
  const memory: SessionMemory = { trunkEncapsulation: new Map(), subifEncapsulation: new Set() };
  let state = start;
  return {
    get state() {
      return state;
    },
    run(rawLine) {
      const text = stripPrompt(rawLine.trim().replace(/[ \t]+/g, ' '));
      if (text === '') return undefined;
      const line = runLine(text, state, memory, opts);
      state = line.after;
      return { ...line, misconceptionIds: detectLineMisconceptions(line, opts) };
    },
    reset(next) {
      state = next;
    },
  };
}

/** Run raw input (one or more lines) from a starting CLI state. */
export function runSession(raw: string, start: CliState, opts: SessionOptions): SessionResult {
  const runner = createRunner(start, opts);
  const lines: SessionLine[] = [];
  for (const rawLine of splitLines(raw)) {
    const line = runner.run(rawLine);
    if (line) lines.push(line);
  }
  return { lines, final: runner.state };
}

export { IOS_MESSAGES };
