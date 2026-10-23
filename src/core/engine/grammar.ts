import { ALL_MODES } from './modes';
import type { ArgType, CommandSignature, DeviceModel, GrammarPack, IosMode } from './types';

/**
 * Grammar packs and the pattern DSL (spec §5.3).
 *
 * | Element    | Meaning                     |
 * |------------|-----------------------------|
 * | `word`     | keyword (prefix-matchable)  |
 * | `<type>`   | argument                    |
 * | `<number:1-255>` | number argument with an allowed range |
 * | `{a|b|c}`  | one of (each may be a sequence) |
 * | `[ … ]`    | optional                    |
 * | `…+`       | repeatable (after one keyword or argument) |
 */

export type PathElement =
  | { kind: 'kw'; word: string; repeat?: boolean }
  | { kind: 'arg'; type: ArgType; repeat?: boolean; min?: number; max?: number };

/** One fully expanded way to type a signature: no optionals or choices left. */
export type Path = PathElement[];

export interface CompiledSignature {
  signature: CommandSignature;
  packId: string;
  /** Every concrete form of the pattern. */
  paths: Path[];
  /** Forms accepted after `no` (from `noPattern`, else the same as `paths`). */
  noPaths?: Path[];
  /** Built-in navigation commands (exit, end, do). */
  nav?: 'exit' | 'end' | 'do';
}

export interface ModeGrammar {
  signatures: CompiledSignature[];
  /** Real IOS keywords at the first position, for realistic ambiguity (spec §5.3). */
  siblings: Set<string>;
}

export type CompiledGrammar = Record<IosMode, ModeGrammar>;

const ARG_TYPES: ArgType[] = [
  'number',
  'vlan-id',
  'vlan-list',
  'as-number',
  'process-id',
  'area',
  'interface',
  'interface-range',
  'subinterface',
  'ipv4',
  'mask',
  'wildcard',
  'ipv4-prefix',
  'ipv6',
  'ipv6-prefix',
  'mac',
  'word',
  'line',
  'password',
];

const MODELS: DeviceModel[] = ['c2960', 'c3560', 'c3650', 'isr2911', 'isr4321', 'host'];

const RULES: NonNullable<CommandSignature['rule']>[] = [
  'trunk-encapsulation-required',
  'subif-encapsulation-required',
  'stp-priority-step',
];

// ---------- DSL parsing ----------

type Node =
  | { kind: 'kw'; word: string; repeat?: boolean }
  | { kind: 'arg'; type: ArgType; repeat?: boolean; min?: number; max?: number }
  | { kind: 'choice'; alternatives: Node[][] }
  | { kind: 'optional'; body: Node[] };

function lex(pattern: string): string[] {
  const out: string[] = [];
  const re = /\s*(\.\.\.\+|…\+|[{}[\]|]|<[a-z0-9-]+(?::\d+-\d+)?>|[^\s{}[\]|<>]+)/gy;
  let m: RegExpExecArray | null;
  let pos = 0;
  while (pos < pattern.length && (m = re.exec(pattern)) !== null) {
    out.push(m[1]!);
    pos = re.lastIndex;
  }
  if (pattern.slice(pos).trim() !== '') throw new Error(`Bad pattern near "${pattern.slice(pos)}"`);
  return out;
}

function parsePattern(pattern: string): Node[] {
  const tokens = lex(pattern);
  let i = 0;

  function parseSeq(stop: string[]): Node[] {
    const seq: Node[] = [];
    while (i < tokens.length && !stop.includes(tokens[i]!)) {
      const t = tokens[i++]!;
      let node: Node;
      if (t === '{') {
        const alternatives: Node[][] = [parseSeq(['|', '}'])];
        while (tokens[i] === '|') {
          i++;
          alternatives.push(parseSeq(['|', '}']));
        }
        if (tokens[i++] !== '}') throw new Error(`Missing "}" in "${pattern}"`);
        node = { kind: 'choice', alternatives };
      } else if (t === '[') {
        const body = parseSeq([']']);
        if (tokens[i++] !== ']') throw new Error(`Missing "]" in "${pattern}"`);
        node = { kind: 'optional', body };
      } else if (t.startsWith('<')) {
        const [name, range] = t.slice(1, -1).split(':');
        const type = name as ArgType;
        if (!ARG_TYPES.includes(type))
          throw new Error(`Unknown argument type ${t} in "${pattern}"`);
        node = { kind: 'arg', type };
        if (range !== undefined) {
          const [min, max] = range.split('-').map(Number) as [number, number];
          if (type !== 'number' || min > max) throw new Error(`Bad range ${t} in "${pattern}"`);
          node = { kind: 'arg', type, min, max };
        }
      } else if (t === '|' || t === '}' || t === ']' || t === '…+' || t === '...+') {
        throw new Error(`Unexpected "${t}" in "${pattern}"`);
      } else {
        node = { kind: 'kw', word: t.toLowerCase() };
      }
      if (tokens[i] === '…+' || tokens[i] === '...+') {
        if (node.kind !== 'kw' && node.kind !== 'arg') {
          throw new Error(`"…+" must follow a keyword or argument in "${pattern}"`);
        }
        node = { ...node, repeat: true };
        i++;
      }
      seq.push(node);
    }
    return seq;
  }

  const seq = parseSeq([]);
  if (i !== tokens.length) throw new Error(`Unexpected "${tokens[i]}" in "${pattern}"`);
  if (seq.length === 0) throw new Error('Empty pattern');
  return seq;
}

function expand(seq: Node[]): Path[] {
  let paths: Path[] = [[]];
  for (const node of seq) {
    let options: Path[];
    if (node.kind === 'kw' || node.kind === 'arg') options = [[node]];
    else if (node.kind === 'optional') options = [[], ...expand(node.body)];
    else options = node.alternatives.flatMap(expand);
    paths = paths.flatMap((p) => options.map((o) => [...p, ...o]));
  }
  return paths;
}

/** Expand a DSL pattern into its concrete paths. Throws on a malformed pattern. */
export function compilePattern(pattern: string): Path[] {
  return expand(parsePattern(pattern)).filter((p) => p.length > 0);
}

// ---------- Pack loading ----------

function fail(packId: string, msg: string): never {
  throw new Error(`Grammar pack "${packId}": ${msg}`);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Runtime check of a pack loaded from JSON. Returns it typed, or throws a clear error. */
export function validatePack(raw: unknown): GrammarPack {
  if (!isObject(raw) || typeof raw.id !== 'string') throw new Error('Grammar pack: missing "id"');
  const id = raw.id;
  if (!isObject(raw.modes)) fail(id, 'missing "modes"');
  for (const [mode, sigs] of Object.entries(raw.modes)) {
    if (!ALL_MODES.includes(mode as IosMode)) fail(id, `unknown mode "${mode}"`);
    if (!Array.isArray(sigs)) fail(id, `"${mode}" must be a list`);
    for (const s of sigs) {
      if (!isObject(s) || typeof s.pattern !== 'string') fail(id, `bad signature in "${mode}"`);
      if (s.enters !== undefined && !ALL_MODES.includes(s.enters as IosMode)) {
        fail(id, `unknown mode in enters: "${String(s.enters)}"`);
      }
      if (s.models !== undefined) {
        if (!Array.isArray(s.models) || s.models.some((m) => !MODELS.includes(m as DeviceModel))) {
          fail(id, `bad models list for "${s.pattern}"`);
        }
      }
      if (s.rule !== undefined && !RULES.includes(s.rule as never)) {
        fail(id, `unknown rule "${String(s.rule)}" for "${s.pattern}"`);
      }
      if (s.noPattern !== undefined && (typeof s.noPattern !== 'string' || s.negatable !== true)) {
        fail(id, `"noPattern" needs a string and "negatable": true for "${s.pattern}"`);
      }
      try {
        compilePattern(s.pattern);
        if (typeof s.noPattern === 'string') compilePattern(s.noPattern);
      } catch (e) {
        fail(id, (e as Error).message);
      }
    }
  }
  if (raw.siblings !== undefined) {
    if (!isObject(raw.siblings)) fail(id, '"siblings" must be an object');
    for (const [mode, words] of Object.entries(raw.siblings)) {
      if (!ALL_MODES.includes(mode as IosMode)) fail(id, `unknown siblings mode "${mode}"`);
      if (!Array.isArray(words) || words.some((w) => typeof w !== 'string')) {
        fail(id, `siblings for "${mode}" must be a list of words`);
      }
    }
  }
  return raw as unknown as GrammarPack;
}

const NAVIGATION: { pattern: string; nav: 'exit' | 'end' | 'do' }[] = [
  { pattern: 'exit', nav: 'exit' },
  { pattern: 'end', nav: 'end' },
  { pattern: 'do <line>', nav: 'do' },
];

/** Show commands that need privileged EXEC (spec App. A.1); other show commands also run in user EXEC. */
const PRIVILEGED_SHOW = ['show running-config', 'show startup-config'];

/**
 * Interface range mode accepts the interface commands (IOS applies them to every member).
 * The generic `config-router` mode accepts the commands of every routing protocol (D-P7-01).
 */
const INHERITS: Partial<Record<IosMode, IosMode[]>> = {
  'config-if-range': ['config-if'],
  'config-router': ['config-router-ospf', 'config-router-rip', 'config-router-eigrp'],
};

/** Merge grammar packs into one grammar, with navigation commands added to every config mode. */
export function compileGrammar(packs: unknown[]): CompiledGrammar {
  const grammar = Object.fromEntries(
    ALL_MODES.map((m) => [m, { signatures: [], siblings: new Set<string>() }]),
  ) as unknown as CompiledGrammar;

  for (const raw of packs) {
    const pack = validatePack(raw);
    for (const [mode, sigs] of Object.entries(pack.modes) as [IosMode, CommandSignature[]][]) {
      for (const signature of sigs) {
        grammar[mode].signatures.push({
          signature,
          packId: pack.id,
          paths: compilePattern(signature.pattern),
          noPaths: signature.noPattern ? compilePattern(signature.noPattern) : undefined,
        });
      }
    }
    for (const [mode, words] of Object.entries(pack.siblings ?? {}) as [IosMode, string[]][]) {
      for (const w of words) grammar[mode].siblings.add(w.toLowerCase());
    }
  }

  for (const [child, parents] of Object.entries(INHERITS) as [IosMode, IosMode[]][]) {
    for (const parent of parents) {
      grammar[child].signatures.push(...grammar[parent].signatures);
      for (const w of grammar[parent].siblings) grammar[child].siblings.add(w);
    }
  }

  // Most show commands also run in user EXEC; the configuration files need privileged EXEC.
  const userPatterns = new Set(grammar['user-exec'].signatures.map((s) => s.signature.pattern));
  for (const sig of grammar['priv-exec'].signatures) {
    const p = sig.signature.pattern;
    if (!p.startsWith('show ') || PRIVILEGED_SHOW.some((w) => p.startsWith(w))) continue;
    if (!userPatterns.has(p)) grammar['user-exec'].signatures.push(sig);
  }

  for (const mode of ALL_MODES) {
    if (mode === 'user-exec' || mode === 'priv-exec') continue;
    for (const { pattern, nav } of NAVIGATION) {
      grammar[mode].signatures.push({
        signature: { pattern },
        packId: 'navigation',
        paths: compilePattern(pattern),
        nav,
      });
    }
    for (const w of ['exit', 'end', 'do', 'no']) grammar[mode].siblings.add(w);
  }
  return grammar;
}
