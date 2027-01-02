import { canonicalParts } from './equivalent';
import { runSession, type SessionLine, type SessionOptions } from './normalize';
import type { LinePart } from './resolve';
import type { CliState, CommandAnswer, ErrorClass, GradeResult } from './types';

/**
 * Compare a learner's answer with the expected answer (spec §5.5).
 * Both sides go through the same parser, so abbreviations and interface forms never matter.
 */

export interface GradeInput {
  /** What the learner typed (one or more lines). */
  input: string;
  /** Where the learner starts, e.g. SW1 in global configuration. */
  start: CliState;
  answer: CommandAnswer;
  /**
   * Lines the model answer types before `answer.lines` to get from `start` to the answer's mode
   * (`enable`, `configure terminal`, `interface f0/5`). They are shown but not required: the
   * answer's lines must run in the right place, and lines that only move between modes are
   * harmless (D-CMD-01).
   */
  prefix?: string[];
  /** Hint, `?` or Tab was used (spec §3.4). */
  assisted?: boolean;
}

interface Keyed {
  key: string;
  line: SessionLine;
  /** Index of the line in its session. */
  index: number;
}

/** Text compared between answer and input; passwords keep their case (spec §5.5). */
function partsKey(parts: LinePart[], insensitive: boolean): string {
  return parts
    .map((p) =>
      insensitive && (p.type === 'word' || p.type === 'line') ? p.text.toLowerCase() : p.text,
    )
    .join(' ');
}

/**
 * Where a line really ran. EXEC commands (and `do …`) all count as EXEC; a mode-entering
 * command typed in a sub-mode ran in global configuration (IOS jumps there, spec §5.4).
 */
function placeOf(line: SessionLine): string {
  if (line.parsed?.inner) return 'exec|';
  if (line.viaGlobal) return 'global|';
  const { mode, context } = line.before;
  if (mode === 'user-exec' || mode === 'priv-exec') return 'exec|';
  return `${mode}|${context ?? ''}`;
}

function keyOf(line: SessionLine, answer: CommandAnswer): string {
  const parsed = line.parsed;
  if (!parsed) return line.text;
  const insensitive = (answer.nameCase ?? 'insensitive') === 'insensitive';
  // `do show …` in config mode and `show …` after leaving config mode are the same answer.
  const text = partsKey(partsOf(line), insensitive);
  // `any` is multiset equality of the lines (spec §5.5); the other rules also check the context.
  return answer.order === 'any' ? text : `${placeOf(line)}|${text}`;
}

function isExitOrEnd(line: SessionLine): boolean {
  return line.navigation === 'exit' || line.navigation === 'end';
}

/** A line that only moves between modes: `enable`, `configure terminal`, `interface …`, `end`. */
function onlyMoves(line: SessionLine): boolean {
  if (line.navigation === 'exit' || line.navigation === 'end') return true;
  if (line.navigation) return false;
  return line.before.mode !== line.after.mode || line.before.context !== line.after.context;
}

/** `show …` in EXEC mode or `do show …` in a config mode. */
function isShowLine(line: SessionLine): boolean {
  const parsed = line.parsed;
  if (!parsed) return false;
  if (parsed.inner) return parsed.inner.parts[0]?.text === 'show';
  return placeOf(line) === 'exec|' && parsed.parts[0]?.text === 'show';
}

function keyed(lines: SessionLine[], answer: CommandAnswer): Keyed[] {
  return lines.map((line, index) => ({ key: keyOf(line, answer), line, index }));
}

/** The EtherChannel protocol a `channel-group … mode …` line negotiates with, if any. */
function groupProtocol(line: SessionLine): 'lacp' | 'pagp' | undefined {
  const parts = line.parsed?.parts;
  if (!parts || line.parsed!.negated || parts[0]?.text !== 'channel-group') return undefined;
  const mode = parts[3]?.text;
  if (mode === 'active' || mode === 'passive') return 'lacp';
  if (mode === 'desirable' || mode === 'auto') return 'pagp';
  return undefined;
}

/**
 * `channel-protocol lacp|pagp` only restates what the answer's `channel-group … mode …` in the
 * same place already says (active/passive = LACP, desirable/auto = PAgP), so it changes
 * nothing (D-QA-17, Joseph 2027-01-01). A protocol that does not match the mode is still extra.
 */
function redundantProtocol(line: SessionLine, expected: SessionLine[]): boolean {
  const parts = line.parsed?.parts;
  if (!parts || line.parsed!.negated || parts[0]?.text !== 'channel-protocol') return false;
  const protocol = parts[1]?.text;
  const place = placeOf(line);
  return expected.some((e) => placeOf(e) === place && groupProtocol(e) === protocol);
}

/** The command form of a line, used to pair "same command, other value" lines. */
function formOf(line: SessionLine): string | undefined {
  const parsed = line.parsed?.inner ?? line.parsed;
  if (!parsed) return undefined;
  return `${parsed.negated ? 'no ' : ''}${parsed.signature.signature.pattern}`;
}

/** The parts compared between answer and input: equivalent forms are made one (D-QA-16, D-QA-19). */
function partsOf(line: SessionLine): LinePart[] {
  const parsed = line.parsed?.inner ?? line.parsed;
  return parsed ? canonicalParts(parsed) : [];
}

/** The line that entered the context `line` ran in (e.g. `vlan 41` for `name SALES`). */
function enteringLine(lines: SessionLine[], index: number): number | undefined {
  const { mode, context } = lines[index]!.before;
  for (let j = index - 1; j >= 0; j--) {
    const l = lines[j]!;
    const entered = l.before.mode !== l.after.mode || l.before.context !== l.after.context;
    if (entered && l.after.mode === mode && l.after.context === context) return j;
  }
  return undefined;
}

type Diff = NonNullable<GradeResult['diff']>;

function tokenDiff(got: LinePart[], want: LinePart[], line: number): Diff {
  const diff: Diff = [];
  for (let t = 0; t < Math.max(got.length, want.length); t++) {
    if (got[t]?.text !== want[t]?.text) {
      diff.push({ line, tokenIndex: t, expected: want[t]?.text, got: got[t]?.text });
    }
  }
  return diff;
}

/** Diff of a learner line against the expected line of the same form. */
function lineDiff(u: Keyed, e: Keyed, userLines: SessionLine[], expLines: SessionLine[]): Diff {
  const diff = tokenDiff(partsOf(u.line), partsOf(e.line), u.index);
  if (diff.length > 0) return diff;
  // Same words, different context: the difference is in the line that entered the context.
  const uj = enteringLine(userLines, u.index);
  const ej = enteringLine(expLines, e.index);
  if (uj !== undefined && ej !== undefined) {
    const d = tokenDiff(partsOf(userLines[uj]!), partsOf(expLines[ej]!), uj);
    if (d.length > 0) return d;
  }
  return [
    { line: u.index, tokenIndex: 0, expected: e.line.before.context, got: u.line.before.context },
  ];
}

interface Comparison {
  outcome: GradeResult['outcome'];
  errorClass?: ErrorClass;
  diff?: GradeResult['diff'];
  score: number;
  /** Nothing required was typed, but another command was (e.g. a `show` for a config task). */
  typedOther?: boolean;
}

/** Strict order: the expected lines appear in order; anything in between must be tolerated. */
function inOrder(user: Keyed[], expected: Keyed[], tolerated: (k: Keyed) => boolean): boolean {
  let k = 0;
  for (const u of user) {
    if (k < expected.length && u.key === expected[k]!.key) k++;
    else if (!tolerated(u)) return false;
  }
  return k === expected.length;
}

function compare(
  user: Keyed[],
  expected: Keyed[],
  answer: CommandAnswer,
  tolerated: (k: Keyed) => boolean,
  userLines: SessionLine[],
  expLines: SessionLine[],
): Comparison {
  const remaining = [...expected];
  const extra: Keyed[] = [];
  let matched = 0;
  for (const u of user) {
    const i = remaining.findIndex((e) => e.key === u.key);
    if (i >= 0) {
      remaining.splice(i, 1);
      matched++;
    } else {
      extra.push(u);
    }
  }
  const harmful = extra.filter((e) => !tolerated(e));
  const score = matched - harmful.length - remaining.length;

  if (remaining.length === 0 && harmful.length === 0) {
    if (answer.order === 'strict' && !inOrder(user, expected, tolerated)) {
      return { outcome: 'partial', errorClass: 'wrong-order', score: score - 0.5 };
    }
    return { outcome: 'correct', score };
  }

  // Same command, different value: pair each extra line with a missing line of the same form.
  const unpaired = [...remaining];
  const diff: Diff = [];
  for (const e of harmful) {
    const i = unpaired.findIndex((r) => formOf(r.line) === formOf(e.line));
    if (i < 0) continue;
    const [m] = unpaired.splice(i, 1);
    for (const d of lineDiff(e, m!, userLines, expLines)) {
      // A context difference points at the entering line, which may already be listed.
      if (!diff.some((x) => x.line === d.line && x.tokenIndex === d.tokenIndex)) diff.push(d);
    }
  }
  if (diff.length > 0) return { outcome: 'incorrect', errorClass: diffClass(diff), diff, score };

  if (harmful.length === 0 && matched > 0) {
    return { outcome: 'partial', errorClass: 'missing-line', score };
  }
  if (remaining.length === 0) return { outcome: 'incorrect', errorClass: 'extra-line', score };
  if (matched === 0 && harmful.length === 0) {
    // None of the task's lines was typed. Moving between modes (enable, conf t) does not count
    // as an answer, so "part of the configuration is missing" would mislead (design review #1).
    const typedOther = user.some((u) => !onlyMoves(u.line));
    return { outcome: 'incorrect', errorClass: 'missing-command', score, typedOther };
  }
  return { outcome: 'incorrect', errorClass: 'wrong-command', score };
}

/**
 * What kind of difference a same-command diff is (Joseph, 2026-10-23): a line that stops short
 * (e.g. `show running-config` for `show running-config | include hostname`) or goes on too long
 * is not "a different value".
 */
function diffClass(diff: Diff): ErrorClass {
  if (diff.every((d) => d.got === undefined && d.expected !== undefined)) {
    const first = diff.reduce((a, b) => (b.tokenIndex < a.tokenIndex ? b : a));
    return first.expected === '|' ? 'missing-filter' : 'missing-part';
  }
  if (diff.every((d) => d.expected === undefined && d.got !== undefined)) return 'extra-part';
  return 'wrong-value';
}

/** Answer-level detectors that need the task, not only the typed line (spec App. D). */
function answerMisconceptions(user: SessionLine[], expected: SessionLine[]): string[] {
  const ids: string[] = [];
  const startsWith = (l: SessionLine, words: string[]) =>
    words.every((w, i) => l.parsed?.parts[i]?.text === w);
  const allowed = ['switchport', 'trunk', 'allowed', 'vlan'];
  const expectsAdd = expected.some(
    (l) => startsWith(l, allowed) && l.parsed?.parts[4]?.text === 'add',
  );
  const typedReplace = user.some(
    (l) => !l.error && startsWith(l, allowed) && l.parsed?.parts[4]?.kind === 'arg',
  );
  if (expectsAdd && typedReplace) ids.push('M-ALLOWED-OVERWRITE');
  return ids;
}

/** Parse an expected answer. A failure here is a content bug, so it throws. */
export function parseExpected(
  lines: string[],
  start: CliState,
  opts: SessionOptions,
): SessionLine[] {
  const session = runSession(lines.join('\n'), start, opts);
  const bad = session.lines.find((l) => l.error);
  if (bad) {
    throw new Error(`Expected answer does not parse: "${bad.text}" (${bad.error!.message})`);
  }
  return session.lines;
}

export function grade(input: GradeInput, opts: SessionOptions): GradeResult {
  const { answer, start } = input;
  const session = runSession(input.input, start, opts);
  const normalizedInput = session.lines.map((l) => l.parsed?.normalized ?? l.text);
  const lineMisconceptions = new Set(session.lines.flatMap((l) => l.misconceptionIds));
  const prefix = input.prefix ?? [];
  const alternatives = [answer.lines, ...(answer.alternatives ?? [])].map((lines) =>
    parseExpected([...prefix, ...lines], start, opts),
  );
  const expected = alternatives[0]!.map((l) => l.parsed?.normalized ?? l.text);
  const assisted = input.assisted ?? false;

  // A line IOS rejects changes nothing on a real router: the learner reads the error and types
  // it again (D-QA-09). Rejected lines are left out; if the rest is right, so is the answer.
  const failed = session.lines.findIndex((l) => l.error);
  const rejected = failed >= 0 ? session.lines[failed]! : undefined;
  const iosMessage = rejected && {
    line: failed,
    text: rejected.error!.message,
    caretColumn: rejected.error!.caret,
  };

  const allowNav = answer.allowExtra === 'navigation';
  const user = keyed(session.lines, answer).filter((k) => !k.line.error);
  let best: Comparison | undefined;
  for (const alt of alternatives) {
    // exit/end are optional when navigation is allowed, and when the answer ends in a show
    // command (leaving config mode first is as good as `do show …`, spec §5.4). An answer made
    // only of navigation lines (e.g. `end`) still needs them.
    const own = alt.slice(prefix.length);
    const navOptional = allowNav || own.some(isShowLine);
    const onlyNav = own.every(isExitOrEnd);
    const required = keyed(alt, answer).filter(
      (k) => k.index >= prefix.length && (onlyNav || !(navOptional && isExitOrEnd(k.line))),
    );
    const tolerated = (k: Keyed) =>
      (navOptional && isExitOrEnd(k.line)) ||
      (allowNav && isShowLine(k.line)) ||
      (prefix.length > 0 && onlyMoves(k.line)) ||
      redundantProtocol(k.line, own);
    const c = compare(user, required, answer, tolerated, session.lines, alt);
    if (!best || c.score > best.score || (c.outcome === 'correct' && best.outcome !== 'correct')) {
      best = c;
    }
    if (c.outcome === 'correct') break;
  }

  if (rejected && best!.outcome === 'correct') {
    // A rejected line in the answer's own mode was a try at the command itself.
    const own = alternatives[0]![prefix.length]?.before;
    const retry = session.lines.some(
      (l) => l.error && own !== undefined && l.before.mode === own.mode,
    );
    return {
      outcome: 'correct',
      normalizedInput,
      expected,
      iosMessage,
      misconceptionIds: [],
      assisted,
      recovered: retry ? 'answer' : 'path',
    };
  }
  if (
    rejected &&
    (best!.errorClass === 'missing-line' ||
      best!.errorClass === 'missing-command' ||
      best!.errorClass === undefined)
  ) {
    // A required line is missing and IOS rejected a line: the last rejected line is most likely
    // the failed try at it, and its IOS message says best what went wrong. Otherwise (a wrong
    // value, an extra line) the comparison says it, and a typo elsewhere is beside the point.
    const last = session.lines.findLastIndex((l) => l.error);
    const e = session.lines[last]!.error!;
    return {
      outcome: 'incorrect',
      errorClass: e.errorClass,
      normalizedInput,
      expected,
      iosMessage: { line: last, text: e.message, caretColumn: e.caret },
      misconceptionIds: [...lineMisconceptions],
      assisted,
    };
  }

  // Misconception detectors run only when the answer is not correct (spec §5.2).
  const misconceptionIds =
    best!.outcome === 'correct'
      ? []
      : [
          ...new Set([
            ...lineMisconceptions,
            ...answerMisconceptions(session.lines, alternatives[0]!),
          ]),
        ];

  return {
    outcome: best!.outcome,
    errorClass: best!.typedOther ? 'wrong-command' : best!.errorClass,
    normalizedInput,
    expected,
    diff: best!.diff,
    misconceptionIds,
    assisted,
  };
}
