import { checkOutputs, type InvestigateDevice } from '../diagnose/investigate';
import { parseInterface } from '../engine/interfaces';
import { Lab, replayLab, taskResults } from '../sim/lab';
import { generatedShow } from '../sim/show';
import { checkTopology } from '../diagnose/topology';
import { compileGrammar, type CompiledGrammar } from '../engine/grammar';
import { DETECTED_MISCONCEPTIONS } from '../engine/misconceptions';
import { isSubConfigMode, prompt } from '../engine/modes';
import { runSession } from '../engine/normalize';
import { resolveLine } from '../engine/resolve';
import type { DeviceModel } from '../engine/types';
import {
  canonicalResponse,
  gradeQuestion,
  isGradable,
  isIosContext,
  labSpec,
  solutionLines,
  startState,
  commandStart,
  pathLines,
  type GradableType,
} from './grade';
import type { ContentBundle, ContentIssue } from './loader';
import { makeVariant, placeholders } from './params';
import { ID_KIND, type Question, type QuestionOf, type SubItem, type Topology } from './schema';

/**
 * Cross-file checks and self-grading behind `npm run content:check` (spec §4.9, §8.10).
 */

export interface CheckOptions {
  /** Variants generated per parameterised template (spec §4.5: 50). */
  variants?: number;
}

export interface CheckReport {
  issues: ContentIssue[];
  /** Variants that graded themselves correct. */
  variantsChecked: number;
}

/** Every string inside a value. */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === 'object')
    for (const v of Object.values(value)) strings(v, out);
  return out;
}

function duplicates(ids: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const id of ids) (seen.has(id) ? dup : seen).add(id);
  return [...dup];
}

export function checkContent(bundle: ContentBundle, opts: CheckOptions = {}): CheckReport {
  const issues: ContentIssue[] = [];
  const error = (where: string, message: string) =>
    issues.push({ severity: 'error', where, message });
  const warn = (where: string, message: string) =>
    issues.push({ severity: 'warning', where, message });
  const variants = opts.variants ?? 50;

  const topicIds = new Set(bundle.topics.map((t) => t.id));
  const atoms = new Map(bundle.atoms.map((a) => [a.item.id, a.item]));
  const misconceptionIds = new Set(bundle.misconceptions.map((m) => m.id));
  const topologyIds = new Set(bundle.topologies.map((t) => t.item.id));

  // ---------- Unique ids ----------
  const unique: [string, string[]][] = [
    ['topic', bundle.topics.map((t) => t.id)],
    ['atom', bundle.atoms.map((a) => a.item.id)],
    ['question', bundle.questions.map((q) => q.item.id)],
    ['misconception', bundle.misconceptions.map((m) => m.id)],
    ['topology', bundle.topologies.map((t) => t.item.id)],
    ['grammar pack', bundle.grammar.map((g) => g.item.id)],
  ];
  for (const [kind, ids] of unique) {
    for (const id of duplicates(ids)) error(id, `duplicate ${kind} id`);
  }

  // ---------- Grammar ----------
  let grammar: CompiledGrammar | undefined;
  try {
    grammar = compileGrammar(bundle.grammar.map((g) => g.item));
  } catch (e) {
    error('content/grammar', (e as Error).message);
  }
  // Atoms named by grammar signatures must exist once their topic has atoms.
  const topicsWithAtoms = new Set(bundle.atoms.map((a) => a.item.topicId));
  for (const { item: pack, path } of bundle.grammar) {
    for (const sigs of Object.values(pack.modes)) {
      for (const sig of sigs ?? []) {
        const topic = sig.atom?.split('.')[0];
        if (sig.atom && topic && topicsWithAtoms.has(topic) && !atoms.has(sig.atom)) {
          error(`${path} [${sig.pattern}]`, `unknown atom "${sig.atom}"`);
        }
      }
    }
  }

  // ---------- Topics ----------
  for (const topic of bundle.topics) {
    for (const p of topic.prerequisites) {
      if (!topicIds.has(p))
        error(`content/topics.json [${topic.id}]`, `unknown prerequisite "${p}"`);
    }
  }
  for (const order of duplicates(bundle.topics.map((t) => String(t.order)))) {
    error('content/topics.json', `two topics share order ${order}`);
  }

  // ---------- Misconceptions ----------
  for (const m of bundle.misconceptions) {
    for (const t of m.topics) {
      if (!topicIds.has(t)) error(`content/misconceptions.json [${m.id}]`, `unknown topic "${t}"`);
    }
    const inEngine = (DETECTED_MISCONCEPTIONS as readonly string[]).includes(m.id);
    if ((m.detector === 'engine') !== inEngine) {
      error(
        `content/misconceptions.json [${m.id}]`,
        inEngine
          ? 'the engine detects this one: set "detector": "engine"'
          : 'no engine detector exists for this id',
      );
    }
  }
  for (const id of DETECTED_MISCONCEPTIONS) {
    if (!misconceptionIds.has(id))
      error('content/misconceptions.json', `missing entry for engine detector ${id}`);
  }

  // ---------- Topologies ----------
  for (const { item: topo, path } of bundle.topologies) {
    for (const p of checkTopology(topo)) error(`${path} [${topo.id}]`, p);
  }
  const topologies = new Map(bundle.topologies.map((t) => [t.item.id, t.item]));

  // ---------- Atoms ----------
  for (const { item: atom, path } of bundle.atoms) {
    const where = `${path} [${atom.id}]`;
    if (!topicIds.has(atom.topicId)) error(where, `unknown topic "${atom.topicId}"`);
    for (const v of atom.verifyWith ?? []) {
      const target = atoms.get(v);
      if (!target) error(where, `verifyWith names unknown atom "${v}"`);
      else if (target.kind !== 'verify') error(where, `verifyWith "${v}" is not a verify atom`);
    }
    if (atom.kind === 'config' && !atom.verifyWith?.length) {
      warn(where, 'config atoms should name a verify atom (verifyWith)');
    }
    // The example must be a command the engine accepts in the atom's mode.
    if (
      grammar &&
      atom.example &&
      atom.mode &&
      isIosContext({ device: 'X', mode: atom.mode, prompt: '#' })
    ) {
      const session = runSession(
        atom.example,
        { hostname: 'X', mode: atom.mode as never },
        { grammar },
      );
      const bad = session.lines.find((l) => l.error);
      if (bad)
        error(where, `example "${bad.text}" does not parse in ${atom.mode}: ${bad.error!.message}`);
    }
  }

  // ---------- Questions ----------
  let variantsChecked = 0;
  for (const { item: q, path } of bundle.questions) {
    const where = `${path} [${q.id}]`;
    checkQuestionShape(q, where, error, warn);
    if (!topicIds.has(q.topicId)) error(where, `unknown topic "${q.topicId}"`);
    for (const a of q.atoms) if (!atoms.has(a)) error(where, `unknown atom "${a}"`);
    for (const m of q.misconceptions ?? []) {
      if (!misconceptionIds.has(m)) error(where, `unknown misconception "${m}"`);
    }
    const topoRefs = [
      q.topologyId,
      ...('exhibits' in q
        ? q.exhibits.map((e) => (e.kind === 'topology' ? e.topologyId : undefined))
        : []),
    ];
    for (const t of topoRefs) if (t && !topologyIds.has(t)) error(where, `unknown topology "${t}"`);
    if (grammar) checkDiagnose(q, where, grammar, topologies, error);

    // Placeholders must name params, and params should be used.
    const params = Object.keys(q.params ?? {});
    const used = new Set(strings(q).flatMap(placeholders));
    for (const name of used)
      if (!params.includes(name)) error(where, `placeholder {${name}} has no param`);
    for (const name of params) {
      if (
        !used.has(name) &&
        !Object.values(q.params ?? {}).some((p) => p.kind === 'derived' && p.of === name)
      ) {
        warn(where, `param "${name}" is never used`);
      }
    }

    if (!grammar || !isGradable(q)) continue;
    // Self-grading (spec §8.10): every variant's canonical answer must grade as correct.
    const count = params.length > 0 ? variants : 1;
    for (let attempt = 0; attempt < count; attempt++) {
      const problem = checkVariant(q, attempt, grammar, topologies);
      if (problem) {
        error(where, problem);
        break;
      }
      variantsChecked++;
    }
  }

  // ---------- Coverage (spec §3.2, §3.3) ----------
  // A learner can only practise and master an atom that has questions; a command counts as
  // mastered once Recall (L3) is passed, so command atoms need a level-3 question.
  for (const { item: atom, path } of bundle.atoms) {
    const qs = bundle.questions
      .map((q) => q.item)
      .filter((q) => q.status !== 'draft' && q.atoms.includes(atom.id));
    const where = `${path} [${atom.id}]`;
    if (qs.length === 0) warn(where, 'no question practises this atom yet');
    else if (atom.kind !== 'fact' && !qs.some((q) => q.level >= 3)) {
      warn(where, 'command atom without a level-3 (Recall) question: it can never be mastered');
    }
  }

  issues.sort((a, b) =>
    a.severity === b.severity ? a.where.localeCompare(b.where) : a.severity === 'error' ? -1 : 1,
  );
  return { issues, variantsChecked };
}

type Report = (where: string, message: string) => void;

function checkChoices(
  item: {
    options: { id: string; text: string }[];
    correct: string[];
    optionFeedback?: Record<string, unknown>;
  },
  expected: number,
  where: string,
  error: Report,
) {
  const ids = item.options.map((o) => o.id);
  for (const d of duplicates(ids)) error(where, `duplicate option id "${d}"`);
  for (const d of duplicates(item.options.map((o) => o.text)))
    error(where, `duplicate option text "${d}"`);
  if (item.correct.length !== expected) {
    error(where, `has ${item.correct.length} correct options, expected ${expected}`);
  }
  for (const c of item.correct)
    if (!ids.includes(c)) error(where, `correct option "${c}" does not exist`);
  for (const k of Object.keys(item.optionFeedback ?? {})) {
    if (!ids.includes(k)) error(where, `optionFeedback for unknown option "${k}"`);
  }
}

function checkSubItems(items: SubItem[], where: string, error: Report) {
  for (const d of duplicates(items.map((i) => i.id))) error(where, `duplicate item id "${d}"`);
  for (const item of items) {
    if (item.type === 'mcq') checkChoices(item, 1, `${where} item ${item.id}`, error);
    if (item.type === 'multi-select')
      checkChoices(item, item.selectCount, `${where} item ${item.id}`, error);
  }
}

function checkQuestionShape(q: Question, where: string, error: Report, warn: Report) {
  const m = /^([a-z0-9-]+)\.([a-z0-9-]+)\.([a-z]+)\.(\d{3})$/.exec(q.id);
  if (!m) {
    error(where, 'id must look like "<topic>.<atom-slug>.<kind>.<nnn>"');
  } else {
    if (m[1] !== q.topicId) error(where, `id must start with the topic "${q.topicId}"`);
    if (m[3] !== ID_KIND[q.type])
      error(where, `id kind must be "${ID_KIND[q.type]}" for ${q.type}`);
  }
  if (q.context && isIosContext(q.context)) {
    const want = prompt({ hostname: q.context.device, mode: q.context.mode });
    if (q.context.prompt !== want) error(where, `context.prompt should be "${want}"`);
  }

  switch (q.type) {
    case 'mcq':
      checkChoices(q, 1, where, error);
      break;
    case 'multi-select':
      checkChoices(q, q.selectCount, where, error);
      break;
    case 'match': {
      for (const d of duplicates(q.pairs.map((p) => p.left)))
        error(where, `duplicate left item "${d}"`);
      const rights = q.pairs.map((p) => p.right);
      for (const d of duplicates([...rights, ...(q.extraRight ?? [])]))
        error(where, `duplicate right item "${d}"`);
      break;
    }
    case 'fill-blank': {
      const inTemplate = new Set(
        q.template.flatMap((l) => [...l.matchAll(/\{\{(\d+)\}\}/g)].map((x) => x[1]!)),
      );
      const keys = Object.keys(q.blanks);
      for (const k of inTemplate) if (!keys.includes(k)) error(where, `{{${k}}} has no blank`);
      for (const k of keys)
        if (!inTemplate.has(k)) error(where, `blank "${k}" is not in the template`);
      for (const [k, b] of Object.entries(q.blanks)) {
        if (b.choices && !b.choices.includes(b.accept[0]!))
          error(where, `blank "${k}": choices must include accept[0]`);
        for (const d of duplicates(b.choices ?? []))
          error(where, `blank "${k}": duplicate choice "${d}"`);
      }
      break;
    }
    case 'order-lines': {
      const blocks = q.blocks ?? [];
      const all = blocks.flat();
      for (const d of duplicates(all.map(String))) error(where, `line ${d} is in two blocks`);
      for (const b of blocks) {
        if (b.some((i) => i >= q.lines.length))
          error(where, `block [${b.join(',')}] names a missing line`);
        if (b.some((i, k) => k > 0 && i !== b[k - 1]! + 1)) {
          error(where, `block [${b.join(',')}] must list consecutive lines in order`);
        }
      }
      for (const d of q.distractors ?? [])
        if (q.lines.includes(d)) error(where, `distractor "${d}" is also a line`);
      if (q.blockOrder === 'any' && blocks.length === 0)
        warn(where, 'blockOrder "any" without blocks');
      break;
    }
    case 'type-command':
      if (!q.context) error(where, 'type-command questions need a context');
      else if (!isIosContext(q.context)) error(where, 'host shell contexts are not supported yet');
      break;
    case 'exhibit':
    case 'investigate':
      checkSubItems(q.items, where, error);
      if (q.type === 'investigate' && !(q.startDevice in q.devices)) {
        error(where, `startDevice "${q.startDevice}" is not in devices`);
      }
      break;
    case 'config-lab':
    case 'troubleshoot-lab': {
      for (const d of duplicates(q.tasks.map((t) => t.id)))
        error(where, `duplicate task id "${d}"`);
      const devices = Object.keys(q.devices);
      for (const t of q.tasks) {
        for (const c of t.checks) {
          if (!devices.includes(c.device))
            error(where, `task ${t.id}: check on unknown device "${c.device}"`);
        }
        for (const sol of t.solution) {
          if (!devices.includes(sol.device))
            error(where, `task ${t.id}: solution for unknown device "${sol.device}"`);
        }
      }
      if (q.type === 'troubleshoot-lab' && q.rootCause) {
        checkSubItems([q.rootCause], where, error);
        if (q.tasks.some((t) => t.id === q.rootCause!.id))
          error(where, `rootCause id "${q.rootCause.id}" is also a task id`);
      }
      break;
    }
  }
}

/**
 * A lab must be solvable and must need solving (D-P7-03): the start-up configuration runs, every
 * solution line is accepted, the tasks fail before (config-lab: each one; troubleshoot-lab: at
 * least one) and pass after their solutions, task by task as Guided mode applies them.
 */
function checkLab(
  q: QuestionOf<'config-lab' | 'troubleshoot-lab'>,
  grammar: CompiledGrammar,
  topology: Topology | undefined,
): string | undefined {
  if (!topology) return `unknown topology "${q.topologyId}"`;
  for (const [name, d] of Object.entries(q.devices)) {
    const node = topology.devices.find((x) => x.id === name);
    if (!node) return `device "${name}" is not in topology "${topology.id}"`;
    if (node.model && node.model !== d.model)
      return `device "${name}" is a ${d.model} but the topology says ${node.model}`;
  }
  for (const l of topology.links) {
    for (const [dev, intf] of [l.a, l.b]) {
      const d = q.devices[dev];
      if (!d) continue;
      if (parseInterface(intf, d.model as DeviceModel)?.canonical !== intf)
        return `topology link ${dev} "${intf}" is not a canonical ${d.model} interface name`;
    }
  }
  const spec = labSpec(q, topology);
  let lab: Lab;
  try {
    lab = new Lab(spec, grammar);
  } catch (e) {
    return `initialConfig: ${(e as Error).message}`;
  }
  for (const [name, d] of Object.entries(spec.devices)) {
    const outputs = d.outputs ?? [];
    const problem = checkOutputs({ model: d.model, outputs }, { grammar })[0];
    if (problem) return `${name}: ${problem}`;
    for (const o of outputs) {
      const r = resolveLine(o.command, { grammar, mode: 'priv-exec', model: d.model });
      if (r.ok && generatedShow(r.normalized.toLowerCase(), lab.devices, lab.links, name)) {
        return `${name}: "${o.command}" is generated from the lab state; do not store it`;
      }
    }
  }
  const before = taskResults(lab, q.tasks);
  const failing = q.tasks.filter((t) => !before[t.id]);
  if (q.type === 'config-lab' && failing.length < q.tasks.length) {
    return `task ${q.tasks.find((t) => before[t.id])!.id} already passes before any change`;
  }
  if (failing.length === 0) return 'every task already passes before any change';
  for (const [device, lines] of Object.entries(solutionLines(q.tasks))) {
    for (const text of lines) {
      const out = lab.run(device, text);
      if (out.error) return `${device}: solution line "${text}" is refused: ${out.error.message}`;
    }
  }
  const after = taskResults(lab, q.tasks);
  const stillFailing = q.tasks.find((t) => !after[t.id]);
  if (stillFailing) return `task ${stillFailing.id} fails after the full solution`;
  // Guided mode applies the tasks one by one: each must pass once its own lines ran.
  const guided = replayLab(spec, grammar, {});
  for (const task of q.tasks) {
    for (const [device, lines] of Object.entries(solutionLines([task]))) {
      for (const text of lines) guided.run(device, text);
    }
    if (!taskResults(guided, [task])[task.id])
      return `task ${task.id} fails after its own solution`;
  }
  return undefined;
}

/**
 * Show outputs must belong to real show commands (spec §4.7), and the devices of an investigate
 * scenario must be in its topology so they can be tapped.
 */
function checkDiagnose(
  q: Question,
  where: string,
  grammar: CompiledGrammar,
  topologies: Map<string, Topology>,
  error: Report,
) {
  if (q.type === 'exhibit') {
    for (const e of q.exhibits) {
      if (e.kind !== 'cli-output') continue;
      const r = resolveLine(e.command, { grammar, mode: 'priv-exec' });
      if (!r.ok) error(where, `exhibit ${e.id}: "${e.command}" does not parse: ${r.message}`);
      else if (r.parts[0]?.text !== 'show')
        error(where, `exhibit ${e.id}: "${e.command}" is not a show command`);
    }
  }
  if (q.type === 'investigate') {
    const topo = topologies.get(q.topologyId);
    for (const [name, device] of Object.entries(q.devices)) {
      for (const p of checkOutputs(device as InvestigateDevice, { grammar }))
        error(where, `${name}: ${p}`);
      if (device.outputs.length === 0) error(where, `${name} has no outputs`);
      if (topo && !topo.devices.some((d) => d.id === name)) {
        error(where, `device "${name}" is not in topology "${topo.id}"`);
      }
    }
  }
}

/** Generate one variant and grade its canonical answer. Returns a problem, or undefined. */
function checkVariant(
  q: QuestionOf<GradableType>,
  attempt: number,
  grammar: CompiledGrammar,
  topologies: Map<string, Topology>,
): string | undefined {
  let v: QuestionOf<GradableType>;
  try {
    v = makeVariant(q, attempt).question;
  } catch (e) {
    return `variant ${attempt}: ${(e as Error).message}`;
  }
  const label = `variant ${attempt}`;
  const left = strings(v).flatMap(placeholders);
  if (left.length > 0) return `${label}: unfilled placeholder {${left[0]}}`;
  if (
    (v.type === 'mcq' || v.type === 'multi-select') &&
    duplicates(v.options.map((o) => o.text)).length > 0
  ) {
    return `${label}: two options have the same text`;
  }

  // Lines shown to the learner as IOS commands must parse in the stated context.
  const shown =
    v.type === 'order-lines'
      ? v.lines
      : v.type === 'fill-blank'
        ? v.template.map((l) =>
            l.replace(/\{\{(\d+)\}\}/g, (_, k: string) => v.blanks[k]?.accept[0] ?? ''),
          )
        : undefined;
  if (isIosContext(v.context) && shown) {
    const session = runSession(shown.join('\n'), startState(v.context), {
      grammar,
      model: v.context.model as DeviceModel,
    });
    const bad = session.lines.find((l) => l.error);
    if (bad) return `${label}: line "${bad.text}" does not parse: ${bad.error!.message}`;
  }

  // A typing question starts at `R1>` (D-CMD-01): the way into its mode must work.
  if (v.type === 'type-command' && isIosContext(v.context)) {
    const ctx = v.context;
    const start = commandStart(ctx);
    if (isSubConfigMode(ctx.mode) && start.mode !== ctx.mode && !ctx.enter) {
      return `${label}: context needs "enter" (the lines that reach ${ctx.mode}) or "from": "${ctx.mode}"`;
    }
    const path = pathLines(ctx);
    const session = runSession(path.join('\n'), start, {
      grammar,
      model: ctx.model as DeviceModel,
    });
    const bad = session.lines.find((l) => l.error);
    if (bad) return `${label}: path line "${bad.text}" does not parse: ${bad.error!.message}`;
    if (session.final.mode !== ctx.mode) {
      return `${label}: the path to the answer ends in ${session.final.mode}, not ${ctx.mode}`;
    }
  }

  if (v.type === 'config-lab' || v.type === 'troubleshoot-lab') {
    const problem = checkLab(v, grammar, topologies.get(v.topologyId));
    if (problem) return `${label}: ${problem}`;
  }

  try {
    const responses = [canonicalResponse(v)];
    if (v.type === 'type-command') {
      const path = isIosContext(v.context) ? pathLines(v.context) : [];
      for (const alt of v.answer.alternatives ?? [])
        responses.push({ type: 'type-command', input: [...path, ...alt].join('\n') });
    }
    for (const response of responses) {
      const result = gradeQuestion(v, response, { grammar, topologies });
      if (result.outcome !== 'correct') {
        const detail = result.command
          ? ` (${result.command.errorClass ?? ''}${result.command.iosMessage ? `: ${result.command.iosMessage.text}` : ''})`
          : '';
        return `${label}: canonical answer graded ${result.outcome}${detail}`;
      }
    }
  } catch (e) {
    return `${label}: ${(e as Error).message}`;
  }
  return undefined;
}
