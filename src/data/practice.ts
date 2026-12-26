import {
  isGradable,
  pathAtoms,
  type CommandAtom,
  type GradableType,
  type Misconception,
  type QuestionOf,
  type Scenario,
  type Topic,
  type Topology,
} from '@/core/content';
import { loadBundledContent } from './content';

/**
 * The content the practice screens use: questions a learner can answer now (not drafts), grouped
 * by topic, plus atoms and misconceptions for feedback and the Library.
 */

export const PRACTICE_TYPES = [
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

export type PracticeQuestion = QuestionOf<(typeof PRACTICE_TYPES)[number]>;

export interface PracticeContent {
  topics: Topic[];
  questions: Map<string, PracticeQuestion>;
  byTopic: Map<string, PracticeQuestion[]>;
  atoms: Map<string, CommandAtom>;
  atomsByTopic: Map<string, CommandAtom[]>;
  misconceptions: Map<string, Misconception>;
  /** Words from the typed answers of each topic, for token-builder distractors. */
  tokenPool: Map<string, string[]>;
  /** Topologies by id (exhibits and investigate scenarios). */
  topologies: Map<string, Topology>;
  /** Scenario sets by id, and per topic in file order (only those whose steps can all be asked). */
  scenarios: Map<string, Scenario>;
  scenariosByTopic: Map<string, Scenario[]>;
  /** Commands a typing question needs on the way to its answer (`router ospf 1`, D-QA-08). */
  prereqs: Map<string, string[]>;
}

function isPracticeQuestion(q: QuestionOf<GradableType>): q is PracticeQuestion {
  if (!(PRACTICE_TYPES as readonly string[]).includes(q.type)) return false;
  return true;
}

let cached: PracticeContent | undefined;

export function practiceContent(): PracticeContent {
  if (cached) return cached;
  const { bundle } = loadBundledContent();
  const questions = new Map<string, PracticeQuestion>();
  const byTopic = new Map<string, PracticeQuestion[]>();
  const tokenPool = new Map<string, string[]>();
  for (const { item } of bundle.questions) {
    if (item.status === 'draft' || !isGradable(item) || !isPracticeQuestion(item)) continue;
    questions.set(item.id, item);
    // Scenario-only steps (D-UX-09) are reached through their set, never a topic session.
    if (item.scenarioOnly) continue;
    byTopic.set(item.topicId, [...(byTopic.get(item.topicId) ?? []), item]);
    if (item.type === 'type-command') {
      // Lines with {params} still in them are skipped; their words are not real tokens.
      const words = item.answer.lines
        .flatMap((l) => l.split(/\s+/))
        .filter((w) => w !== '' && !w.includes('{'));
      tokenPool.set(item.topicId, [...(tokenPool.get(item.topicId) ?? []), ...words]);
    }
  }
  const atoms = new Map(bundle.atoms.map(({ item }) => [item.id, item]));
  const atomsByTopic = new Map<string, CommandAtom[]>();
  for (const atom of atoms.values()) {
    atomsByTopic.set(atom.topicId, [...(atomsByTopic.get(atom.topicId) ?? []), atom]);
  }
  const scenarios = new Map(
    bundle.scenarios
      .map(({ item }) => item)
      .filter((sc) => sc.status !== 'draft' && sc.steps.every((id) => questions.has(id)))
      .map((sc) => [sc.id, sc]),
  );
  const scenariosByTopic = new Map<string, Scenario[]>();
  for (const sc of scenarios.values()) {
    scenariosByTopic.set(sc.topicId, [...(scenariosByTopic.get(sc.topicId) ?? []), sc]);
  }
  cached = {
    topics: [...bundle.topics].sort((a, b) => a.order - b.order),
    questions,
    byTopic,
    atoms,
    atomsByTopic,
    misconceptions: new Map(bundle.misconceptions.map((m) => [m.id, m])),
    tokenPool,
    topologies: new Map(bundle.topologies.map(({ item }) => [item.id, item])),
    scenarios,
    scenariosByTopic,
    prereqs: new Map([...questions.values()].map((q) => [q.id, pathAtoms(q, [...atoms.values()])])),
  };
  return cached;
}

/**
 * Questions an exam may ask (spec §7.2, D-P8-04): the quick question types, from the given
 * topics (all when empty). Topics tagged `extra` (RIP, EIGRP config) are not exam objectives.
 */
export function examQuestions(
  content: PracticeContent,
  topicIds: readonly string[],
  types: readonly string[],
): PracticeQuestion[] {
  const inScope = new Set(
    content.topics
      .filter((t) => t.examWeight !== 'extra')
      .filter((t) => topicIds.length === 0 || topicIds.includes(t.id))
      .map((t) => t.id),
  );
  return [...content.questions.values()].filter(
    (q) => !q.scenarioOnly && inScope.has(q.topicId) && types.includes(q.type),
  );
}
