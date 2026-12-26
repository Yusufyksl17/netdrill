import type { z } from 'zod';
import type { GrammarPack } from '../engine/types';
import {
  CommandAtomSchema,
  GrammarPackSchema,
  MisconceptionsFileSchema,
  QuestionSchema,
  ScenariosFileSchema,
  TopicsFileSchema,
  TopologySchema,
  type CommandAtom,
  type Misconception,
  type Question,
  type Scenario,
  type Topic,
  type Topology,
} from './schema';

/**
 * Turns the raw JSON files of `content/` into validated, typed content (spec §8.3).
 * Pure: the caller reads the files (Node `fs` in `scripts/`, `import.meta.glob` in the app).
 */

export interface ContentFile {
  /** Path relative to the repository root, e.g. `content/topics/vlans/atoms.json`. */
  path: string;
  data: unknown;
}

export interface ContentSource {
  topics: ContentFile;
  misconceptions: ContentFile;
  grammar: ContentFile[];
  topologies: ContentFile[];
  /** `content/topics/<topicId>/atoms.json` */
  atoms: ContentFile[];
  /** `content/topics/<topicId>/questions/*.json` */
  questions: ContentFile[];
  /** `content/topics/<topicId>/scenarios.json` (optional per topic). */
  scenarios?: ContentFile[];
}

export interface ContentIssue {
  severity: 'error' | 'warning';
  /** File, plus the item id when the issue is about one item. */
  where: string;
  message: string;
}

export interface Located<T> {
  item: T;
  path: string;
}

export interface ContentBundle {
  topics: Topic[];
  misconceptions: Misconception[];
  grammar: Located<GrammarPack>[];
  topologies: Located<Topology>[];
  atoms: Located<CommandAtom>[];
  questions: Located<Question>[];
  scenarios: Located<Scenario>[];
}

function zodIssues(path: string, error: z.ZodError, data: unknown): ContentIssue[] {
  return error.issues.map((issue) => {
    // Name the item (e.g. the question id) when the problem is inside a list of items.
    let where = path;
    const first = issue.path[0];
    if (Array.isArray(data) && typeof first === 'number') {
      const item = data[first] as { id?: unknown } | undefined;
      where += typeof item?.id === 'string' ? ` [${item.id}]` : ` [#${first}]`;
    } else if (
      data &&
      typeof data === 'object' &&
      typeof (data as { id?: unknown }).id === 'string'
    ) {
      where += ` [${(data as { id: string }).id}]`;
    }
    const at = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
    return { severity: 'error', where, message: `${at}${issue.message}` };
  });
}

/**
 * Sort the files of `content/` (paths relative to the repository root) into a `ContentSource`.
 * Throws when `topics.json` or `misconceptions.json` is missing.
 */
export function sourceFromFiles(files: ContentFile[]): ContentSource {
  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));
  const one = (path: string) => {
    const file = sorted.find((f) => f.path === path);
    if (!file) throw new Error(`missing ${path}`);
    return file;
  };
  const under = (re: RegExp) => sorted.filter((f) => re.test(f.path));
  return {
    topics: one('content/topics.json'),
    misconceptions: one('content/misconceptions.json'),
    grammar: under(/^content\/grammar\/[^/]+\.json$/),
    topologies: under(/^content\/topologies\/[^/]+\.json$/),
    atoms: under(/^content\/topics\/[^/]+\/atoms\.json$/),
    questions: under(/^content\/topics\/[^/]+\/questions\/[^/]+\.json$/),
    scenarios: under(/^content\/topics\/[^/]+\/scenarios\.json$/),
  };
}

/** Topic folder of a file under `content/topics/<topicId>/`. */
export function topicOfPath(path: string): string | undefined {
  return /(?:^|\/)topics\/([^/]+)\//.exec(path)?.[1];
}

export interface LoadOptions {
  /**
   * Skip schema validation and take the files as they are. For the production app only:
   * `content:check` validates every file in CI, and validating ~1,000 items again on each start
   * costs a phone about half a second (spec §8.11). The schemas have no defaults or transforms,
   * so the result is the same for valid content.
   */
  trusted?: boolean;
}

export function loadContent(
  src: ContentSource,
  options: LoadOptions = {},
): { bundle: ContentBundle; issues: ContentIssue[] } {
  const issues: ContentIssue[] = [];
  const bundle: ContentBundle = {
    topics: [],
    misconceptions: [],
    grammar: [],
    topologies: [],
    atoms: [],
    questions: [],
    scenarios: [],
  };

  function parse<S extends z.ZodType>(file: ContentFile, schema: S): z.infer<S> | undefined {
    if (options.trusted) return file.data as z.infer<S>;
    const r = schema.safeParse(file.data);
    if (r.success) return r.data;
    issues.push(...zodIssues(file.path, r.error, file.data));
    return undefined;
  }

  bundle.topics = parse(src.topics, TopicsFileSchema) ?? [];
  bundle.misconceptions = parse(src.misconceptions, MisconceptionsFileSchema) ?? [];

  for (const file of src.grammar) {
    const pack = parse(file, GrammarPackSchema);
    if (pack) bundle.grammar.push({ item: pack as GrammarPack, path: file.path });
  }
  for (const file of src.topologies) {
    const topo = parse(file, TopologySchema);
    if (topo) bundle.topologies.push({ item: topo, path: file.path });
  }

  const checkFolder = (path: string, item: { id: string; topicId: string }) => {
    const folder = topicOfPath(path);
    if (folder !== undefined && folder !== item.topicId) {
      issues.push({
        severity: 'error',
        where: `${path} [${item.id}]`,
        message: `topicId "${item.topicId}" does not match the folder "${folder}"`,
      });
    }
  };

  /** Items of a list file are validated one by one, so one bad item does not hide the rest. */
  function parseItems<S extends z.ZodType>(file: ContentFile, schema: S): z.infer<S>[] {
    const list = Array.isArray(file.data) ? (file.data as unknown[]) : [file.data];
    const out: z.infer<S>[] = [];
    if (options.trusted) return list as z.infer<S>[];
    list.forEach((data, i) => {
      const r = schema.safeParse(data);
      if (r.success) out.push(r.data);
      else {
        const label = (data as { id?: unknown } | null)?.id;
        const where = `${file.path} [${typeof label === 'string' ? label : `#${i}`}]`;
        for (const issue of r.error.issues) {
          const at = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
          issues.push({ severity: 'error', where, message: `${at}${issue.message}` });
        }
      }
    });
    return out;
  }

  for (const file of src.atoms) {
    if (!Array.isArray(file.data)) {
      issues.push({ severity: 'error', where: file.path, message: 'an atoms file must be a list' });
      continue;
    }
    for (const atom of parseItems(file, CommandAtomSchema)) {
      checkFolder(file.path, atom);
      bundle.atoms.push({ item: atom, path: file.path });
    }
  }
  // A question file holds one question or a list of them.
  for (const file of src.questions) {
    for (const question of parseItems(file, QuestionSchema)) {
      checkFolder(file.path, question);
      bundle.questions.push({ item: question, path: file.path });
    }
  }
  const questionTopic = new Map(bundle.questions.map(({ item }) => [item.id, item.topicId]));
  for (const file of src.scenarios ?? []) {
    for (const scenario of parse(file, ScenariosFileSchema) ?? []) {
      checkFolder(file.path, scenario);
      for (const step of scenario.steps) {
        const topic = questionTopic.get(step);
        if (topic !== scenario.topicId) {
          issues.push({
            severity: 'error',
            where: `${file.path} [${scenario.id}]`,
            message:
              topic === undefined
                ? `step "${step}" is not a question`
                : `step "${step}" belongs to topic "${topic}"`,
          });
        }
      }
      bundle.scenarios.push({ item: scenario, path: file.path });
    }
  }
  const inScenario = new Set(bundle.scenarios.flatMap(({ item }) => item.steps));
  for (const { item, path } of bundle.questions) {
    if (item.scenarioOnly && !inScenario.has(item.id)) {
      issues.push({
        severity: 'error',
        where: `${path} [${item.id}]`,
        message: 'scenarioOnly question is not a step of any scenario set',
      });
    }
  }
  return { bundle, issues };
}
