import type { CompiledGrammar, CompiledSignature, Path, PathElement } from './grammar';
import {
  parseInterface,
  parseInterfaceRangeDetailed,
  resolveType,
  typesFor,
  type InterfaceType,
} from './interfaces';
import { isConfigMode, MODES } from './modes';
import { tokenize, type Token } from './tokenize';
import type { ArgType, DeviceModel, IosMode } from './types';
import { VALUE_PARSERS } from './values';

/**
 * Prefix resolution for one command line in one mode (spec §5.3).
 *
 * The parser walks every concrete path of every signature in parallel, one token at a time:
 * - collect the keywords expected at this position (plus `siblings` at the first position);
 * - one keyword starts with the token → resolved; several → the exact one wins, otherwise
 *   `% Ambiguous command`; none → try the arguments expected here;
 * - nothing fits → `% Invalid input detected at '^' marker.` under the token;
 * - the line ends before any path is complete → `% Incomplete command.`
 */

export interface LinePart {
  text: string;
  kind: 'kw' | 'arg';
  type?: ArgType;
}

export interface ParsedLine {
  ok: true;
  signature: CompiledSignature;
  /** Normalised command: full keywords, canonical interface names, normalised values. */
  normalized: string;
  parts: LinePart[];
  negated: boolean;
  /** Present for `do <exec command>`: the inner command parsed in privileged EXEC mode. */
  inner?: ParsedLine;
  /** Present when an output filter (`| include …`) follows a show command. */
  filter?: { keyword: string; pattern: string };
}

export type LineErrorKind =
  'invalid' | 'ambiguous' | 'incomplete' | 'unknown-command' | 'not-supported' | 'rejected';

export interface LineError {
  ok: false;
  kind: LineErrorKind;
  /** IOS-style message, e.g. `% Invalid input detected at '^' marker.` */
  message: string;
  /** Character offset in the line for the `^` marker (invalid input only). */
  caret?: number;
  /** Token index where parsing stopped. */
  tokenIndex: number;
}

export type LineResult = ParsedLine | LineError;

export interface ResolveOptions {
  grammar: CompiledGrammar;
  mode: IosMode;
  model?: DeviceModel;
}

export const IOS_MESSAGES = {
  invalid: "% Invalid input detected at '^' marker.",
  incomplete: '% Incomplete command.',
  ambiguous: (input: string) => `% Ambiguous command:  "${input}"`,
  unknown: '% Unknown command or computer name, or unable to find computer address',
} as const;

interface State {
  sig: CompiledSignature;
  path: Path;
  elem: number;
  pos: number;
  parts: LinePart[];
  negated: boolean;
  /** Parked at the end of the line after an interface type with no number yet (`int gig`). */
  parked?: boolean;
}

/** Signatures usable on this model. */
function available(sigs: CompiledSignature[], model?: DeviceModel): CompiledSignature[] {
  return sigs.filter((s) => !model || !s.signature.models || s.signature.models.includes(model));
}

function initialStates(opts: ResolveOptions): State[] {
  const states: State[] = [];
  const config = isConfigMode(opts.mode);
  for (const sig of available(opts.grammar[opts.mode].signatures, opts.model)) {
    for (const path of sig.paths) {
      states.push({ sig, path, elem: 0, pos: 0, parts: [], negated: false });
    }
    if (config && sig.signature.negatable) {
      for (const path of sig.noPaths ?? sig.paths) {
        states.push({
          sig,
          path: [{ kind: 'kw', word: 'no' }, ...path],
          elem: 0,
          pos: 0,
          parts: [],
          negated: true,
        });
      }
    }
  }
  return states;
}

interface ArgMatch {
  consumed: number;
  value: string;
}

/**
 * Try to read an argument at token `i`. Returns the possible readings, the bad offset, or
 * `incomplete` when the token is a valid start but the line ends too early (`int gig`).
 */
function matchArg(
  el: Extract<PathElement, { kind: 'arg' }>,
  tokens: Token[],
  i: number,
  line: string,
  model?: DeviceModel,
): ArgMatch[] | { offset: number } | 'incomplete' {
  const { type } = el;
  const tok = tokens[i]!;
  const rest = line.slice(tok.start);
  switch (type) {
    case 'line':
      return [{ consumed: tokens.length - i, value: rest }];
    case 'interface-range': {
      const r = parseInterfaceRangeDetailed(rest, model);
      if (r.ok) return [{ consumed: tokens.length - i, value: r.value }];
      // `interface range fa` names a type but no numbers yet.
      if (
        tokens.length === i + 1 &&
        /^[A-Za-z-]+$/.test(tok.text) &&
        resolveType(tok.text, model)
      ) {
        return 'incomplete';
      }
      return { offset: r.offset };
    }
    case 'interface':
    case 'subinterface': {
      const out: ArgMatch[] = [];
      const one = parseInterface(tok.text, model);
      if (one) out.push({ consumed: 1, value: one.canonical });
      const next = tokens[i + 1];
      if (/^[A-Za-z-]+$/.test(tok.text) && next) {
        const two = parseInterface(`${tok.text} ${next.text}`, model);
        if (two) out.push({ consumed: 2, value: two.canonical });
      }
      const filtered = type === 'subinterface' ? out.filter((m) => m.value.includes('.')) : out;
      if (filtered.length > 0) return filtered;
      if (!next && /^[A-Za-z-]+$/.test(tok.text) && resolveType(tok.text, model))
        return 'incomplete';
      return { offset: 0 };
    }
    default: {
      const r = VALUE_PARSERS[type]!(tok.text);
      if (!r.ok) return { offset: r.offset };
      const n = Number(r.value);
      if (el.min !== undefined && el.max !== undefined && (n < el.min || n > el.max)) {
        return { offset: 0 };
      }
      return [{ consumed: 1, value: r.value }];
    }
  }
}

function advance(s: State, consumed: number, part: LinePart): State[] {
  const el = s.path[s.elem]!;
  const base = { ...s, pos: s.pos + consumed, parts: [...s.parts, part] };
  const next = [{ ...base, elem: s.elem + 1 }];
  if (el.repeat) next.push({ ...base, elem: s.elem });
  return next;
}

function errorAt(
  kind: LineErrorKind,
  tokenIndex: number,
  message: string,
  caret?: number,
): LineError {
  return { ok: false, kind, message, caret, tokenIndex };
}

/** Parse one command line (prompt already stripped) in one mode. */
export function resolveLine(line: string, opts: ResolveOptions): LineResult {
  const tokens = tokenize(line);
  if (tokens.length === 0) return errorAt('incomplete', 0, IOS_MESSAGES.incomplete);

  // Output filters: `show … | include X` (spec §5.8). Split before parsing the command itself.
  const pipeAt = tokens.findIndex((t) => t.text === '|');
  if (pipeAt >= 0 && !isConfigMode(opts.mode)) {
    return resolveWithFilter(line, tokens, pipeAt, opts);
  }

  const { byPos, best } = walk(line, tokens, opts, tokens.length);

  const done = byPos.get(tokens.length) ?? [];
  const complete = done.find((s) => s.elem === s.path.length);
  if (complete) return finish(complete, line, opts);
  if (done.length > 0) return errorAt('incomplete', tokens.length, IOS_MESSAGES.incomplete);
  const err = best ?? errorAt('invalid', 0, IOS_MESSAGES.invalid, 0);
  // In EXEC modes IOS treats an unknown single word as a host name to connect to (spec App. E).
  if (
    err.kind === 'invalid' &&
    err.tokenIndex === 0 &&
    tokens.length === 1 &&
    !isConfigMode(opts.mode)
  ) {
    return errorAt('unknown-command', 0, IOS_MESSAGES.unknown);
  }
  return err;
}

interface Walk {
  byPos: Map<number, State[]>;
  best?: LineError;
}

/** Keywords that may come next for the live states at token position `p`. */
function keywordsAt(live: State[], p: number, opts: ResolveOptions) {
  const words = new Set<string>();
  for (const s of live) {
    const el = s.path[s.elem]!;
    if (el.kind === 'kw') words.add(el.word);
  }
  const siblingWords = new Set<string>();
  const afterNo = p === 1 && live.some((s) => s.negated && s.elem === 1);
  if (p === 0 || afterNo) {
    for (const w of opts.grammar[opts.mode].siblings) {
      if (p === 1 && (w === 'no' || w === 'do' || w === 'exit' || w === 'end')) continue;
      siblingWords.add(w);
    }
  }
  return { words, siblingWords, afterNo };
}

/** Run the parser over the tokens before `stopAt`; states are keyed by token position. */
function walk(line: string, tokens: Token[], opts: ResolveOptions, stopAt: number): Walk {
  const byPos = new Map<number, State[]>();
  byPos.set(0, initialStates(opts));
  let best: LineError | undefined;
  const keep = (e: LineError) => {
    if (!best || e.tokenIndex >= best.tokenIndex) best = e;
  };

  for (let p = 0; p < stopAt; p++) {
    const states = byPos.get(p);
    if (!states || states.length === 0) continue;
    byPos.delete(p);
    const tok = tokens[p]!;
    const typed = tok.text.toLowerCase();
    const live = states.filter((s) => s.elem < s.path.length);
    const { words, siblingWords, afterNo } = keywordsAt(live, p, opts);
    const candidates = [...new Set([...words, ...siblingWords])].filter((w) => w.startsWith(typed));

    if (candidates.length > 0) {
      let word: string | undefined;
      if (candidates.includes(typed)) word = typed;
      else if (candidates.length === 1) word = candidates[0];
      if (!word) {
        keep(
          errorAt(
            'ambiguous',
            p,
            IOS_MESSAGES.ambiguous(line.slice(0, tok.start + tok.text.length)),
          ),
        );
        continue;
      }
      if (!words.has(word)) {
        // A command of another device model (e.g. `switchport` on a router) is invalid input.
        if (opts.model && hasFirstWord(opts.grammar[opts.mode].signatures, word, afterNo)) {
          keep(errorAt('invalid', p, IOS_MESSAGES.invalid, tok.start));
          continue;
        }
        const what = afterNo ? `no ${word}` : word;
        keep(
          errorAt(
            'not-supported',
            p,
            `NetDrill does not simulate "${what}" in ${MODES[opts.mode].name} yet.`,
          ),
        );
        continue;
      }
      for (const s of live) {
        const el = s.path[s.elem]!;
        if (el.kind === 'kw' && el.word === word) {
          for (const n of advance(s, 1, { text: word, kind: 'kw' })) push(byPos, n);
        }
      }
      continue;
    }

    // No keyword fits: try the arguments expected here.
    let anyArg = false;
    let badOffset: number | undefined;
    for (const s of live) {
      const el = s.path[s.elem]!;
      if (el.kind !== 'arg') continue;
      const m = matchArg(el, tokens, p, line, opts.model);
      if (m === 'incomplete') {
        // Parked at the end of the line without completing: reported as `% Incomplete command.`
        anyArg = true;
        push(byPos, { ...s, pos: tokens.length, parked: true });
      } else if (Array.isArray(m)) {
        anyArg = true;
        for (const r of m) {
          for (const n of advance(s, r.consumed, { text: r.value, kind: 'arg', type: el.type })) {
            push(byPos, n);
          }
        }
      } else if (badOffset === undefined || m.offset > badOffset) {
        badOffset = m.offset;
      }
    }
    if (!anyArg) {
      keep(errorAt('invalid', p, IOS_MESSAGES.invalid, tok.start + (badOffset ?? 0)));
    }
  }

  return { byPos, best };
}

/** True when some signature (for any model) starts with `word` (after `no` when negated). */
function hasFirstWord(sigs: CompiledSignature[], word: string, negated: boolean): boolean {
  return sigs.some((s) => {
    if (negated && !s.signature.negatable) return false;
    const paths = negated ? (s.noPaths ?? s.paths) : s.paths;
    return paths.some((path) => path[0]?.kind === 'kw' && path[0].word === word);
  });
}

function push(byPos: Map<number, State[]>, s: State) {
  const list = byPos.get(s.pos);
  if (list) list.push(s);
  else byPos.set(s.pos, [s]);
}

function finish(s: State, line: string, opts: ResolveOptions): LineResult {
  const { signature, nav } = s.sig;
  if (nav === 'do') {
    // `do <exec command>`: parse the rest in privileged EXEC mode (spec §5.4).
    const lineArg = s.parts[1]!.text;
    const argStart = line.length - lineArg.length;
    const inner = resolveLine(lineArg, { ...opts, mode: 'priv-exec' });
    if (!inner.ok) {
      const tokenIndex = inner.tokenIndex + 1;
      if (inner.kind === 'unknown-command') {
        // No host lookup after `do`: IOS marks the word itself as invalid input.
        return errorAt('invalid', tokenIndex, IOS_MESSAGES.invalid, argStart);
      }
      if (inner.kind === 'ambiguous') {
        const tok = tokenize(lineArg)[inner.tokenIndex];
        const end = tok ? tok.start + tok.text.length : lineArg.length;
        return errorAt(
          'ambiguous',
          tokenIndex,
          IOS_MESSAGES.ambiguous(line.slice(0, argStart + end)),
        );
      }
      return {
        ...inner,
        tokenIndex,
        caret: inner.caret !== undefined ? inner.caret + argStart : undefined,
      };
    }
    return {
      ok: true,
      signature: s.sig,
      normalized: `do ${inner.normalized}`,
      parts: [{ text: 'do', kind: 'kw' }, ...inner.parts],
      negated: false,
      inner,
    };
  }
  const normalized =
    signature.aliasOf && !s.negated ? signature.aliasOf : s.parts.map((p) => p.text).join(' ');
  const parts: LinePart[] =
    signature.aliasOf && !s.negated
      ? signature.aliasOf.split(' ').map((text) => ({ text, kind: 'kw' as const }))
      : s.parts;
  return { ok: true, signature: s.sig, normalized, parts, negated: s.negated };
}

const FILTERS = ['include', 'exclude', 'begin', 'section'];
const FILTER_SIBLINGS = ['append', 'count', 'format', 'redirect', 'tee'];

function resolveWithFilter(
  line: string,
  tokens: Token[],
  pipeAt: number,
  opts: ResolveOptions,
): LineResult {
  const pipe = tokens[pipeAt]!;
  const head = resolveLine(line.slice(0, pipe.start).trimEnd(), opts);
  if (!head.ok) return head;
  if (head.parts[0]?.text !== 'show') {
    return errorAt('invalid', pipeAt, IOS_MESSAGES.invalid, pipe.start);
  }
  const kwTok = tokens[pipeAt + 1];
  if (!kwTok) return errorAt('incomplete', pipeAt + 1, IOS_MESSAGES.incomplete);
  const typed = kwTok.text.toLowerCase();
  const matches = [...FILTERS, ...FILTER_SIBLINGS].filter((f) => f.startsWith(typed));
  const keyword = matches.includes(typed) ? typed : matches.length === 1 ? matches[0] : undefined;
  if (matches.length === 0) {
    return errorAt('invalid', pipeAt + 1, IOS_MESSAGES.invalid, kwTok.start);
  }
  if (!keyword) {
    return errorAt(
      'ambiguous',
      pipeAt + 1,
      IOS_MESSAGES.ambiguous(line.slice(0, kwTok.start + kwTok.text.length)),
    );
  }
  if (!FILTERS.includes(keyword)) {
    return errorAt('not-supported', pipeAt + 1, `NetDrill does not simulate "| ${keyword}" yet.`);
  }
  const patTok = tokens[pipeAt + 2];
  if (!patTok) return errorAt('incomplete', pipeAt + 2, IOS_MESSAGES.incomplete);
  const pattern = line.slice(patTok.start);
  return {
    ...head,
    normalized: `${head.normalized} | ${keyword} ${pattern}`,
    // The filter is part of the answer: `show run | include X` is not `show run`.
    parts: [
      ...head.parts,
      { text: '|', kind: 'kw' },
      { text: keyword, kind: 'kw' },
      { text: pattern, kind: 'arg' },
    ],
    filter: { keyword, pattern },
  };
}

/**
 * `do <exec command>` in a configuration mode: Tab and `?` work on the rest of the line as in
 * privileged EXEC mode, like IOS. Undefined unless the first word is `do` and a space follows.
 */
function afterDo(line: string, opts: ResolveOptions) {
  if (!isConfigMode(opts.mode)) return undefined;
  const tokens = tokenize(line);
  const first = tokens[0];
  if (!first || (tokens.length === 1 && !/\s$/.test(line))) return undefined;
  const word = completeLine(first.text, opts);
  if (word.line.trim() !== 'do') return undefined;
  const restStart = tokens[1]?.start ?? line.length;
  return {
    head: line.slice(0, restStart),
    rest: line.slice(restStart),
    opts: { ...opts, mode: 'priv-exec' as const },
  };
}

export interface Completion {
  /** The line with the last word completed (and a trailing space), or unchanged. */
  line: string;
  completed: boolean;
  /** Keywords that start with the last word (sorted). */
  candidates: string[];
}

/**
 * IOS-style Tab completion (spec §5.6): the last word is completed when exactly one keyword
 * expected at that position starts with it. Arguments (numbers, names) are never completed.
 */
export function completeLine(line: string, opts: ResolveOptions): Completion {
  const inner = afterDo(line, opts);
  if (inner) {
    const c = completeLine(inner.rest, inner.opts);
    return { ...c, line: inner.head + c.line };
  }
  const unchanged = (candidates: string[] = []): Completion => ({
    line,
    completed: false,
    candidates,
  });
  if (line === '' || /\s$/.test(line)) return unchanged();
  const tokens = tokenize(line);
  const last = tokens.length - 1;
  const tok = tokens[last];
  if (!tok || tokens.some((t) => t.text === '|')) return unchanged();
  const { byPos } = walk(line, tokens, opts, last);
  const live = (byPos.get(last) ?? []).filter((s) => s.elem < s.path.length);
  if (live.length === 0) return unchanged();
  const { words, siblingWords } = keywordsAt(live, last, opts);
  const typed = tok.text.toLowerCase();
  const keywords = [...new Set([...words, ...siblingWords])]
    .filter((w) => w.startsWith(typed))
    .sort();
  const types = interfaceTypesAt(live, opts.model).filter((t) => t.toLowerCase().startsWith(typed));
  const candidates = [...keywords, ...types];
  const head = line.slice(0, tok.start);
  if (keywords.includes(typed) || (keywords.length === 1 && types.length === 0)) {
    const word = keywords.includes(typed) ? typed : keywords[0]!;
    return { line: `${head}${word} `, completed: true, candidates };
  }
  // An interface type completes to its full name with no space, like IOS: `int po` → `int
  // Port-channel`, then the number follows (`Port-channel5`). Only when the parser would accept
  // the typed prefix too, so Tab never turns an invalid word into a valid one.
  if (keywords.length === 0 && types.length === 1 && resolveType(typed, opts.model) === types[0]) {
    if (tok.text === types[0]) return unchanged(candidates);
    return { line: `${head}${types[0]}`, completed: true, candidates };
  }
  return unchanged(candidates);
}

const INTERFACE_ARGS: ArgType[] = ['interface', 'subinterface', 'interface-range'];

/** Interface types that may start here: some live state expects an interface argument. */
function interfaceTypesAt(live: State[], model?: DeviceModel): InterfaceType[] {
  const expects = live.some((s) => {
    const el = s.path[s.elem]!;
    return !s.parked && el.kind === 'arg' && INTERFACE_ARGS.includes(el.type);
  });
  return expects ? typesFor(model) : [];
}

/**
 * IOS-style `?` help (spec §5.6). After a space: what may come next (keywords, `<argument>`
 * placeholders and `<cr>` when the command is already complete). After a partial word: the
 * keywords that start with it.
 */
export function helpAt(line: string, opts: ResolveOptions): string[] {
  const inner = afterDo(line, opts);
  if (inner) return helpAt(inner.rest, inner.opts);
  if (line.trim() !== '' && !/\s$/.test(line)) return completeLine(line, opts).candidates;
  const tokens = tokenize(line);
  if (tokens.some((t) => t.text === '|')) return [];
  const { byPos } = walk(line, tokens, opts, tokens.length);
  const states = byPos.get(tokens.length) ?? [];
  const live = states.filter((s) => s.elem < s.path.length);
  const { words, siblingWords } = keywordsAt(live, tokens.length, opts);
  const args = new Set<string>();
  for (const s of live) {
    const el = s.path[s.elem]!;
    if (el.kind !== 'arg') continue;
    if (INTERFACE_ARGS.includes(el.type)) {
      // `interface ?` lists the interface types, `interface gig ?` asks for the number.
      if (s.parked) args.add('<number>');
      continue;
    }
    args.add(el.min !== undefined ? `<${el.min}-${el.max}>` : `<${el.type}>`);
  }
  const out = [...new Set([...words, ...siblingWords])].sort();
  out.push(...interfaceTypesAt(live, opts.model));
  out.push(...[...args].sort());
  if (tokens.length > 0 && states.some((s) => s.elem === s.path.length)) out.push('<cr>');
  return out;
}
