import type { CompiledGrammar } from '../engine/grammar';
import { defaultGrammar } from '../engine/defaultGrammar';
import { gradeHost, type HostShell } from '../engine/host';
import { grade as gradeCommand } from '../engine/matcher';
import { ALL_MODES, isConfigMode, linesToConfig } from '../engine/modes';
import { runSession, type SessionOptions } from '../engine/normalize';
import type { CliState, DeviceModel, GradeResult, IosMode } from '../engine/types';
import type { StoredOutput } from '../diagnose/investigate';
import { LAB_START_MODE, replayLab, taskResults, type LabSpec } from '../sim/lab';
import type { CliContext, Question, QuestionOf, SubItem, Topology } from './schema';

/**
 * Graders for every question type (spec §4.4). They work on a concrete variant (params already
 * filled in, see `makeVariant`). `canonicalResponse` gives the answer the author marked as right,
 * which `content:check` feeds back into the grader: every item must grade itself correct.
 */

export type Outcome = 'correct' | 'partial' | 'incorrect';

export type SubResponse = { selected: string[] } | { text: string };

export type Response =
  | { type: 'mcq' | 'multi-select'; selected: string[] }
  /** left → right */
  | { type: 'match'; pairs: Record<string, string> }
  | { type: 'fill-blank'; blanks: Record<string, string> }
  | { type: 'order-lines'; lines: string[] }
  | { type: 'type-command'; input: string; assisted?: boolean }
  | { type: 'exhibit' | 'investigate'; items: Record<string, SubResponse> }
  /** Lines typed on each lab device, in order, starting in user EXEC mode (D-P7-02). */
  | {
      type: 'config-lab' | 'troubleshoot-lab';
      devices: Record<string, string[]>;
      rootCause?: SubResponse;
    };

export interface QuestionResult {
  outcome: Outcome;
  /** type-command: the engine's full result (diff, IOS message, misconceptions). */
  command?: GradeResult;
  /** Per-part results: blanks, match pairs, sub-items. */
  parts?: Record<string, Outcome>;
  /** order-lines: why the order was not accepted. */
  reason?: 'distractor' | 'missing-or-extra' | 'order';
}

export interface GradeOptions {
  grammar?: CompiledGrammar;
  /** Topologies by id: labs need the cabling to know which links come up. */
  topologies?: Map<string, Topology>;
}

/** Question types that have a grader (labs are graded on device state, spec §4.4). */
export const GRADABLE_TYPES = [
  'mcq',
  'multi-select',
  'match',
  'fill-blank',
  'order-lines',
  'type-command',
  'exhibit',
  'investigate',
  'config-lab',
  'troubleshoot-lab',
] as const;
export type GradableType = (typeof GRADABLE_TYPES)[number];

export function isGradable(q: Question): q is QuestionOf<GradableType> {
  return (GRADABLE_TYPES as readonly string[]).includes(q.type);
}

/** True when the context is an IOS prompt the engine can parse (not a host shell). */
export function isIosContext(context?: CliContext): context is CliContext & { mode: IosMode } {
  return context !== undefined && (ALL_MODES as string[]).includes(context.mode);
}

export function startState(context: CliContext & { mode: IosMode }): CliState {
  return { hostname: context.device, mode: context.mode };
}

/** Where a `type-command` terminal starts: user EXEC unless the question says otherwise. */
export function commandStart(context: CliContext & { mode: IosMode }): CliState {
  return { hostname: context.device, mode: (context.from as IosMode | undefined) ?? 'user-exec' };
}

/**
 * Lines that take a `type-command` learner from `commandStart` to the answer's mode, e.g.
 * `enable`, `configure terminal`, `interface f0/5`. The model answer shows them; grading only
 * needs the answer's lines to run in the right place (spec §5.5), so these are not required as
 * such (a show command also runs in user EXEC, where `enable` is not needed).
 */
export function pathLines(context: CliContext & { mode: IosMode }): string[] {
  const from = commandStart(context).mode;
  const to = context.mode;
  if (from === to || to === 'user-exec') return [];
  if (to === 'priv-exec') return from === 'user-exec' ? ['enable'] : [];
  if (isConfigMode(from)) return from === 'global' ? [...(context.enter ?? [])] : [];
  return [...linesToConfig(from), ...(to === 'global' ? [] : (context.enter ?? []))];
}

function sessionOptions(context: CliContext, opts: GradeOptions): SessionOptions {
  return { grammar: opts.grammar ?? defaultGrammar(), model: context.model as DeviceModel };
}

function summarize(parts: Outcome[]): Outcome {
  if (parts.length > 0 && parts.every((p) => p === 'correct')) return 'correct';
  return parts.some((p) => p !== 'incorrect') ? 'partial' : 'incorrect';
}

const clean = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

// ---------- Choice questions ----------

function gradeChoice(correct: string[], selected: string[], multi: boolean): Outcome {
  const right = selected.filter((s) => correct.includes(s));
  const wrong = selected.filter((s) => !correct.includes(s));
  if (!multi) return selected.length === 1 && right.length === 1 ? 'correct' : 'incorrect';
  // Spec §4.4: all correct = correct; some correct and none wrong = partial; any wrong = incorrect.
  if (wrong.length > 0) return 'incorrect';
  if (right.length === correct.length) return 'correct';
  return right.length > 0 ? 'partial' : 'incorrect';
}

function gradeSubItem(item: SubItem, response: SubResponse | undefined): Outcome {
  if (!response) return 'incorrect';
  if (item.type === 'short-answer') {
    return 'text' in response && item.accept.some((a) => clean(a) === clean(response.text))
      ? 'correct'
      : 'incorrect';
  }
  if (!('selected' in response)) return 'incorrect';
  return gradeChoice(item.correct, response.selected, item.type === 'multi-select');
}

// ---------- fill-blank ----------

const BLANK = /\{\{(\d+)\}\}/g;

function fillTemplate(template: string[], blanks: Record<string, string>): string[] {
  return template.map((line) => line.replace(BLANK, (whole, n: string) => blanks[n] ?? whole));
}

/** Normalised lines of a filled template, or undefined when any line fails to parse. */
function normalizedLines(lines: string[], q: QuestionOf<'fill-blank'>, opts: GradeOptions) {
  if (!isIosContext(q.context)) return undefined;
  const session = runSession(
    lines.join('\n'),
    startState(q.context),
    sessionOptions(q.context, opts),
  );
  if (session.lines.some((l) => l.error)) return undefined;
  return session.lines.map((l) => (l.parsed?.normalized ?? l.text).toLowerCase()).join('\n');
}

/**
 * Each blank goes through the normaliser (spec §4.4): the learner's word is put into the line
 * (other blanks hold their canonical answer) and compared with the canonical line, so `tr` for
 * `trunk` is accepted. `exact: true` asks for the exact text.
 */
function gradeFillBlank(
  q: QuestionOf<'fill-blank'>,
  blanks: Record<string, string>,
  opts: GradeOptions,
): QuestionResult {
  const canonical = Object.fromEntries(Object.entries(q.blanks).map(([k, b]) => [k, b.accept[0]!]));
  const parts: Record<string, Outcome> = {};
  for (const [key, blank] of Object.entries(q.blanks)) {
    const value = blanks[key]?.trim() ?? '';
    let ok = value !== '' && blank.accept.some((a) => clean(a) === clean(value));
    if (!ok && value !== '' && !blank.exact) {
      const got = normalizedLines(
        fillTemplate(q.template, { ...canonical, [key]: value }),
        q,
        opts,
      );
      ok =
        got !== undefined &&
        blank.accept.some(
          (a) =>
            normalizedLines(fillTemplate(q.template, { ...canonical, [key]: a }), q, opts) === got,
        );
    }
    parts[key] = ok ? 'correct' : 'incorrect';
  }
  return { outcome: summarize(Object.values(parts)), parts };
}

// ---------- order-lines ----------

/** Blocks as lists of line indexes; lines in no block are blocks of their own. */
function blocksOf(q: QuestionOf<'order-lines'>): number[][] {
  const blocks = (q.blocks ?? []).map((b) => [...b]);
  const covered = new Set(blocks.flat());
  q.lines.forEach((_, i) => {
    if (!covered.has(i)) blocks.push([i]);
  });
  return blocks.sort((a, b) => a[0]! - b[0]!);
}

/** Can `response` be split into the blocks, each block in its own order, blocks in any order? */
function fitsBlocks(response: string[], blocks: string[][], used: boolean[], pos: number): boolean {
  if (pos === response.length) return used.every(Boolean);
  for (let b = 0; b < blocks.length; b++) {
    if (used[b]) continue;
    const block = blocks[b]!;
    if (block.every((line, i) => response[pos + i] === line)) {
      used[b] = true;
      if (fitsBlocks(response, blocks, used, pos + block.length)) return true;
      used[b] = false;
    }
  }
  return false;
}

function gradeOrderLines(q: QuestionOf<'order-lines'>, response: string[]): QuestionResult {
  if (response.some((l) => (q.distractors ?? []).includes(l))) {
    return { outcome: 'incorrect', reason: 'distractor' };
  }
  const sorted = (a: string[]) => [...a].sort().join('\n');
  if (sorted(response) !== sorted(q.lines))
    return { outcome: 'incorrect', reason: 'missing-or-extra' };
  const ok =
    (q.blockOrder ?? 'strict') === 'strict'
      ? response.every((l, i) => l === q.lines[i])
      : fitsBlocks(
          response,
          blocksOf(q).map((b) => b.map((i) => q.lines[i]!)),
          blocksOf(q).map(() => false),
          0,
        );
  return ok ? { outcome: 'correct' } : { outcome: 'partial', reason: 'order' };
}

// ---------- type-command ----------

function gradeTypeCommand(
  q: QuestionOf<'type-command'>,
  input: string,
  assisted: boolean,
  opts: GradeOptions,
): QuestionResult {
  if (!q.context) throw new Error(`${q.id}: type-command questions need a context`);
  if (!isIosContext(q.context)) {
    const command = gradeHost({
      input,
      shell: q.context.mode as HostShell,
      answer: q.answer,
      assisted,
    });
    return { outcome: command.outcome, command };
  }
  const command = gradeCommand(
    {
      input,
      start: commandStart(q.context),
      prefix: pathLines(q.context),
      answer: q.answer,
      assisted,
    },
    sessionOptions(q.context, opts),
  );
  return { outcome: command.outcome, command };
}

// ---------- Labs ----------

export type LabQuestion = QuestionOf<'config-lab' | 'troubleshoot-lab'>;

/** The simulator's view of a lab question: its devices, cabled as in its topology. */
export function labSpec(q: LabQuestion, topology: Topology | undefined): LabSpec {
  return {
    devices: Object.fromEntries(
      Object.entries(q.devices).map(([name, d]): [string, LabSpec['devices'][string]] => [
        name,
        {
          model: d.model as DeviceModel,
          initialConfig: d.initialConfig,
          outputs: 'outputs' in d ? (d.outputs as StoredOutput[] | undefined) : undefined,
        },
      ]),
    ),
    links: (topology?.links ?? []).map((l) => ({ a: l.a, b: l.b })),
  };
}

/**
 * Lines that solve the given tasks, per device: `enable`, `configure terminal`, each task's solution
 * lines, `end` (the solutions are written from global configuration mode).
 */
export function solutionLines(
  tasks: LabQuestion['tasks'],
  pick: (task: LabQuestion['tasks'][number], device: string) => string[] = (t, d) =>
    t.solution.filter((s) => s.device === d).flatMap((s) => s.lines),
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const task of tasks) {
    for (const device of new Set(task.solution.map((s) => s.device))) {
      const lines = pick(task, device);
      if (lines.length > 0) {
        (out[device] ??= []).push(...linesToConfig(LAB_START_MODE), ...lines, 'end');
      }
    }
  }
  return out;
}

/** Each task passes or fails on the final device state; the root cause is one more part. */
function gradeLab(
  q: LabQuestion,
  devices: Record<string, string[]>,
  rootCause: SubResponse | undefined,
  opts: GradeOptions,
): QuestionResult {
  const lab = replayLab(
    labSpec(q, opts.topologies?.get(q.topologyId)),
    opts.grammar ?? defaultGrammar(),
    devices,
  );
  const passed = taskResults(lab, q.tasks);
  const parts: Record<string, Outcome> = Object.fromEntries(
    q.tasks.map((t): [string, Outcome] => [t.id, passed[t.id] ? 'correct' : 'incorrect']),
  );
  if (q.type === 'troubleshoot-lab' && q.rootCause) {
    parts[q.rootCause.id] = gradeSubItem(q.rootCause, rootCause);
  }
  return { outcome: summarize(Object.values(parts)), parts };
}

// ---------- Entry points ----------

export function gradeQuestion(
  q: QuestionOf<GradableType>,
  response: Response,
  opts: GradeOptions = {},
): QuestionResult {
  if (response.type !== q.type && !(q.type === 'multi-select' && response.type === 'mcq')) {
    throw new Error(`${q.id}: a ${response.type} response cannot answer a ${q.type} question`);
  }
  switch (q.type) {
    case 'mcq':
    case 'multi-select': {
      const selected = 'selected' in response ? response.selected : [];
      return { outcome: gradeChoice(q.correct, selected, q.type === 'multi-select') };
    }
    case 'match': {
      const given = response.type === 'match' ? response.pairs : {};
      const parts = Object.fromEntries(
        q.pairs.map((p): [string, Outcome] => [
          p.left,
          given[p.left] === p.right ? 'correct' : 'incorrect',
        ]),
      );
      return { outcome: summarize(Object.values(parts)), parts };
    }
    case 'fill-blank':
      return gradeFillBlank(q, response.type === 'fill-blank' ? response.blanks : {}, opts);
    case 'order-lines':
      return gradeOrderLines(q, response.type === 'order-lines' ? response.lines : []);
    case 'type-command':
      return response.type === 'type-command'
        ? gradeTypeCommand(q, response.input, response.assisted ?? false, opts)
        : { outcome: 'incorrect' };
    case 'config-lab':
    case 'troubleshoot-lab':
      return response.type === q.type
        ? gradeLab(q, response.devices, response.rootCause, opts)
        : { outcome: 'incorrect' };
    case 'exhibit':
    case 'investigate': {
      const given = response.type === q.type ? response.items : {};
      const parts = Object.fromEntries(
        q.items.map((item): [string, Outcome] => [item.id, gradeSubItem(item, given[item.id])]),
      );
      return { outcome: summarize(Object.values(parts)), parts };
    }
  }
}

function canonicalSub(item: SubItem): SubResponse {
  return item.type === 'short-answer' ? { text: item.accept[0]! } : { selected: [...item.correct] };
}

/** The answer the author marked as right. */
export function canonicalResponse(q: QuestionOf<GradableType>): Response {
  switch (q.type) {
    case 'mcq':
    case 'multi-select':
      return { type: q.type, selected: [...q.correct] };
    case 'match':
      return { type: 'match', pairs: Object.fromEntries(q.pairs.map((p) => [p.left, p.right])) };
    case 'fill-blank':
      return {
        type: 'fill-blank',
        blanks: Object.fromEntries(Object.entries(q.blanks).map(([k, b]) => [k, b.accept[0]!])),
      };
    case 'order-lines':
      return { type: 'order-lines', lines: [...q.lines] };
    case 'type-command':
      return {
        type: 'type-command',
        input: [...(isIosContext(q.context) ? pathLines(q.context) : []), ...q.answer.lines].join(
          '\n',
        ),
      };
    case 'exhibit':
    case 'investigate':
      return {
        type: q.type,
        items: Object.fromEntries(q.items.map((item) => [item.id, canonicalSub(item)])),
      };
    case 'config-lab':
    case 'troubleshoot-lab':
      return {
        type: q.type,
        devices: solutionLines(q.tasks),
        rootCause:
          q.type === 'troubleshoot-lab' && q.rootCause ? canonicalSub(q.rootCause) : undefined,
      };
  }
}
