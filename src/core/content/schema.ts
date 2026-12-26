import { z } from 'zod';
import { ALL_MODES } from '../engine/modes';

/**
 * Zod schemas for everything in `content/` (spec §4). Objects are strict, so a misspelt field
 * name in a JSON file is an error instead of being silently ignored.
 */

// ---------- Shared building blocks ----------

/** Text that may be translated (spec §4.8): English is required, other locales optional. */
export const LocalizedSchema = z.object({ en: z.string().min(1) }).catchall(z.string().min(1));

export const ExamRefSchema = z.strictObject({
  version: z.enum(['v1.1', 'v2.0']),
  code: z.string().regex(/^\d+\.\d+$/, 'exam code looks like "2.2"'),
});

export const IosModeSchema = z.enum(ALL_MODES as [string, ...string[]]);
export const HostShellSchema = z.enum(['host-windows', 'host-macos', 'host-linux']);
export const DeviceModelSchema = z.enum(['c2960', 'c3560', 'c3650', 'isr2911', 'isr4321', 'host']);

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const TopicIdSchema = z.string().regex(slug, 'topic ids are lower-case-with-dashes');
/** `<topicId>.<slug>`, e.g. `trunking.allowed-vlan-add`. */
export const AtomIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z0-9]+(?:-[a-z0-9]+)*$/, 'atom ids are "<topic>.<slug>"');
export const MisconceptionIdSchema = z
  .string()
  .regex(/^M-[A-Z0-9]+(?:-[A-Z0-9]+)*$/, 'misconception ids look like "M-NATIVE-MISMATCH"');

const DomainSchema = z.enum([
  'access',
  'addressing',
  'switching',
  'routing',
  'services',
  'security',
  'tools',
]);

// ---------- Topics (§4.1, §4.2) ----------

export const TopicSchema = z.strictObject({
  id: TopicIdSchema,
  title: z.string().min(1),
  domain: DomainSchema,
  order: z.number().int().positive(),
  wave: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  examRefs: z.array(ExamRefSchema),
  examWeight: z.enum(['core', 'supporting', 'extra']),
  prerequisites: z.array(TopicIdSchema),
  summary: LocalizedSchema,
});

export const TopicsFileSchema = z.array(TopicSchema);

// ---------- Command atoms (§4.3) ----------

export const CommandAtomSchema = z
  .strictObject({
    id: AtomIdSchema,
    topicId: TopicIdSchema,
    kind: z.enum(['config', 'verify', 'exec', 'debug', 'host', 'fact']),
    mode: z.union([IosModeSchema, HostShellSchema]).optional(),
    syntax: z.string().min(1).optional(),
    example: z.string().min(1).optional(),
    title: z.string().min(1),
    purpose: LocalizedSchema,
    anatomy: z
      .array(z.strictObject({ token: z.string().min(1), meaning: LocalizedSchema }))
      .optional(),
    defaults: LocalizedSchema.optional(),
    gotchas: z.array(LocalizedSchema).optional(),
    verifyWith: z.array(AtomIdSchema).optional(),
    lookFor: LocalizedSchema.optional(),
    platformNotes: z
      .array(
        z.strictObject({
          platform: z.enum(['packet-tracer', 'ios', 'ios-xe']),
          note: z.string().min(1),
        }),
      )
      .optional(),
    examRefs: z.array(ExamRefSchema).optional(),
    verified: z
      .strictObject({ packetTracer: z.iso.date().optional(), realIos: z.iso.date().optional() })
      .optional(),
  })
  .superRefine((atom, ctx) => {
    if (!atom.id.startsWith(`${atom.topicId}.`)) {
      ctx.addIssue({ code: 'custom', path: ['id'], message: `must start with "${atom.topicId}."` });
    }
    if (atom.kind === 'fact') {
      if (atom.mode !== undefined) {
        ctx.addIssue({ code: 'custom', path: ['mode'], message: 'fact atoms have no mode' });
      }
    } else {
      if (atom.mode === undefined) {
        ctx.addIssue({ code: 'custom', path: ['mode'], message: `${atom.kind} atoms need a mode` });
      }
      if (atom.syntax === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['syntax'],
          message: `${atom.kind} atoms need syntax`,
        });
      }
    }
    // Spec §4.3: every verify atom MUST say what to look for in the output.
    if (atom.kind === 'verify' && atom.lookFor === undefined) {
      ctx.addIssue({ code: 'custom', path: ['lookFor'], message: 'verify atoms need lookFor' });
    }
  });

export const AtomsFileSchema = z.array(CommandAtomSchema);

// ---------- Parameters (§4.5) ----------

export const ParamSpecSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('int'),
    min: z.number().int(),
    max: z.number().int(),
    exclude: z.array(z.number().int()).optional(),
  }),
  z.strictObject({
    kind: z.literal('vlanId'),
    min: z.number().int().min(1).max(4094).optional(),
    max: z.number().int().min(1).max(4094).optional(),
    exclude: z.array(z.number().int()).optional(),
  }),
  z.strictObject({ kind: z.literal('choice'), values: z.array(z.string().min(1)).min(1) }),
  z.strictObject({
    kind: z.literal('ipv4Subnet'),
    prefix: z.number().int().min(8).max(30),
    pool: z.enum(['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16']).optional(),
  }),
  z.strictObject({
    kind: z.literal('derived'),
    of: z.string().min(1),
    expr: z.enum(['network', 'firstHost', 'lastHost', 'broadcast', 'mask', 'wildcard', 'prefix']),
  }),
]);

export const ParamNameSchema = z
  .string()
  .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, 'parameter names are letters, digits and _');

// ---------- Questions (§4.4) ----------

export const CliContextSchema = z.strictObject({
  device: z.string().min(1),
  /** The mode the answer's commands run in; `prompt` is that mode's prompt. */
  mode: z.union([IosModeSchema, HostShellSchema]),
  prompt: z.string().min(1),
  model: DeviceModelSchema.optional(),
  /**
   * `type-command`: where the terminal starts. Default user EXEC (`R1>`), so the learner types
   * the way into `mode` as on the exam (Joseph, D-CMD-01). Set it to `mode` for questions about
   * a mode itself ("without leaving global configuration …", `exit`, `end`).
   */
  from: IosModeSchema.optional(),
  /** `type-command` in a sub-mode: the lines, from global configuration, that enter it. */
  enter: z.array(z.string().min(1)).min(1).optional(),
});

const OptionSchema = z.strictObject({ id: z.string().min(1), text: z.string().min(1) });

const McqFields = {
  options: z.array(OptionSchema).min(3).max(5),
  correct: z.array(z.string().min(1)).min(1),
  optionFeedback: z.record(z.string(), LocalizedSchema).optional(),
  shuffle: z.boolean().optional(),
};

const QuestionBase = {
  id: z.string().min(1),
  rev: z.number().int().min(1),
  topicId: TopicIdSchema,
  atoms: z.array(AtomIdSchema).min(1),
  level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  skill: z.enum(['config', 'verify', 'troubleshoot', 'concept']),
  difficulty: z.number().int().min(1).max(5),
  examRefs: z.array(ExamRefSchema).optional(),
  stem: z.string().min(1),
  params: z.record(ParamNameSchema, ParamSpecSchema).optional(),
  paramConstraints: z
    .strictObject({ distinct: z.array(z.array(z.string())).optional() })
    .optional(),
  context: CliContextSchema.optional(),
  topologyId: z.string().min(1).optional(),
  hint: LocalizedSchema.optional(),
  explanation: LocalizedSchema,
  misconceptions: z.array(MisconceptionIdSchema).optional(),
  tags: z.array(z.string().min(1)).optional(),
  /**
   * Asked only as a step of a scenario set (D-UX-09): left out of normal sessions, reviews and
   * exams, so the set does not repeat a question the learner already met in Diagnose or Quiz.
   */
  scenarioOnly: z.literal(true).optional(),
  status: z.enum(['draft', 'review', 'published']),
};

export const CommandAnswerSchema = z.strictObject({
  lines: z.array(z.string().min(1)).min(1),
  order: z.enum(['strict', 'any', 'mode-aware']),
  alternatives: z.array(z.array(z.string().min(1)).min(1)).optional(),
  allowExtra: z.enum(['none', 'navigation']).optional(),
  nameCase: z.enum(['sensitive', 'insensitive']).optional(),
  semantic: z
    .array(z.strictObject({ check: z.string().min(1), args: z.record(z.string(), z.unknown()) }))
    .optional(),
});

const SourceSchema = z.enum(['packet-tracer', 'ios', 'authored']);

export const ExhibitSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    id: z.string().min(1),
    kind: z.literal('cli-output'),
    device: z.string().min(1),
    /** A host shell command (spec A.28) instead of an IOS `show` command. */
    shell: HostShellSchema.optional(),
    command: z.string().min(1),
    lines: z.array(z.string()),
    source: SourceSchema,
  }),
  z.strictObject({
    id: z.string().min(1),
    kind: z.literal('config'),
    device: z.string().min(1),
    lines: z.array(z.string()),
    source: SourceSchema,
  }),
  z.strictObject({ id: z.string().min(1), kind: z.literal('topology'), topologyId: z.string() }),
]);

export const SubItemSchema = z.discriminatedUnion('type', [
  z.strictObject({
    id: z.string().min(1),
    type: z.literal('mcq'),
    stem: z.string().min(1),
    ...McqFields,
  }),
  z.strictObject({
    id: z.string().min(1),
    type: z.literal('multi-select'),
    stem: z.string().min(1),
    ...McqFields,
    selectCount: z.number().int().min(2),
  }),
  z.strictObject({
    id: z.string().min(1),
    type: z.literal('short-answer'),
    stem: z.string().min(1),
    accept: z.array(z.string().min(1)).min(1),
  }),
]);

const StateCheckSchema = z.strictObject({
  device: z.string().min(1),
  path: z.array(z.union([z.string(), z.number()])),
  op: z.enum(['eq', 'neq', 'includes', 'excludes', 'exists', 'absent']),
  value: z.unknown().optional(),
});

/**
 * One device's lines of a task's model answer, typed from global configuration mode. They are
 * the answer shown after Check, the steps of Guided mode on a phone, and what `content:check`
 * types to prove the task can be solved (D-P7-03).
 */
const LabSolutionSchema = z.strictObject({
  device: z.string().min(1),
  lines: z.array(z.string().min(1)).min(1),
});

const LabFields = {
  topologyId: z.string().min(1),
  tasks: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        text: z.string().min(1),
        checks: z.array(StateCheckSchema).min(1),
        solution: z.array(LabSolutionSchema).min(1),
        /** Wrong lines offered next to the solution in Guided mode. */
        distractors: z.array(z.string().min(1)).optional(),
      }),
    )
    .min(1),
  commandProfile: z.array(z.string().min(1)).min(1),
  timeLimitSec: z.number().int().positive().optional(),
};

const OutputSchema = z.strictObject({ command: z.string().min(1), lines: z.array(z.string()) });

export const QuestionSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...QuestionBase, type: z.literal('mcq'), ...McqFields }),
  z.strictObject({
    ...QuestionBase,
    type: z.literal('multi-select'),
    ...McqFields,
    selectCount: z.number().int().min(2),
  }),
  z.strictObject({
    ...QuestionBase,
    type: z.literal('match'),
    pairs: z
      .array(z.strictObject({ left: z.string().min(1), right: z.string().min(1) }))
      .min(3)
      .max(6),
    extraRight: z.array(z.string().min(1)).optional(),
  }),
  z.strictObject({
    ...QuestionBase,
    type: z.literal('fill-blank'),
    template: z.array(z.string().min(1)).min(1),
    blanks: z.record(
      z.string().regex(/^\d+$/),
      z.strictObject({
        accept: z.array(z.string().min(1)).min(1),
        choices: z.array(z.string().min(1)).min(2).optional(),
        exact: z.boolean().optional(),
      }),
    ),
  }),
  z.strictObject({
    ...QuestionBase,
    type: z.literal('order-lines'),
    lines: z.array(z.string().min(1)).min(2),
    blocks: z.array(z.array(z.number().int().min(0)).min(1)).optional(),
    blockOrder: z.enum(['strict', 'any']).optional(),
    distractors: z.array(z.string().min(1)).optional(),
  }),
  z.strictObject({
    ...QuestionBase,
    type: z.literal('type-command'),
    answer: CommandAnswerSchema,
  }),
  z.strictObject({
    ...QuestionBase,
    type: z.literal('config-lab'),
    ...LabFields,
    devices: z.record(
      z.string(),
      z.strictObject({ model: DeviceModelSchema, initialConfig: z.array(z.string()) }),
    ),
  }),
  z.strictObject({
    ...QuestionBase,
    type: z.literal('exhibit'),
    exhibits: z.array(ExhibitSchema).min(1),
    items: z.array(SubItemSchema).min(1),
  }),
  z.strictObject({
    ...QuestionBase,
    type: z.literal('investigate'),
    topologyId: z.string().min(1),
    devices: z.record(
      z.string(),
      z.strictObject({ model: DeviceModelSchema, outputs: z.array(OutputSchema) }),
    ),
    startDevice: z.string().min(1),
    items: z.array(SubItemSchema).min(1),
  }),
  z.strictObject({
    ...QuestionBase,
    type: z.literal('troubleshoot-lab'),
    ...LabFields,
    devices: z.record(
      z.string(),
      z.strictObject({
        model: DeviceModelSchema,
        initialConfig: z.array(z.string()),
        outputs: z.array(OutputSchema).optional(),
      }),
    ),
    symptom: z.string().min(1),
    rootCause: SubItemSchema.optional(),
  }),
]);

/** A question file holds one question or a list of them. */
export const QuestionsFileSchema = z.union([QuestionSchema, z.array(QuestionSchema)]);

/** Short kind used in question ids: `<topic>.<atom-slug>.<kind>.<nnn>` (spec §4.4). */
export const ID_KIND = {
  mcq: 'mcq',
  'multi-select': 'multi',
  match: 'match',
  'fill-blank': 'fill',
  'order-lines': 'order',
  'type-command': 'type',
  'config-lab': 'lab',
  exhibit: 'exhibit',
  investigate: 'investigate',
  'troubleshoot-lab': 'troubleshoot',
} as const;

// ---------- Misconceptions (App. D) ----------

export const MisconceptionSchema = z.strictObject({
  id: MisconceptionIdSchema,
  title: z.string().min(1),
  /** How the mistake is recognised, in words. */
  detect: z.string().min(1),
  /** `engine`: a detector in `src/core/engine` reports it; `content`: questions test it. */
  detector: z.enum(['engine', 'content']),
  feedback: LocalizedSchema,
  topics: z.array(TopicIdSchema).min(1),
});

export const MisconceptionsFileSchema = z.array(MisconceptionSchema);

// ---------- Topologies (§4.6) ----------

export const TopologySchema = z.strictObject({
  id: z.string().regex(/^topo\.[a-z0-9-]+$/, 'topology ids look like "topo.roas-basic"'),
  devices: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        type: z.enum(['router', 'l2switch', 'l3switch', 'pc', 'server', 'cloud']),
        model: DeviceModelSchema.optional(),
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        label: z.string().optional(),
      }),
    )
    .min(1),
  links: z.array(
    z.strictObject({
      a: z.tuple([z.string(), z.string()]),
      b: z.tuple([z.string(), z.string()]),
      kind: z.enum(['ethernet', 'serial', 'trunk', 'etherchannel']).optional(),
      label: z.string().optional(),
    }),
  ),
  annotations: z
    .array(
      z.strictObject({
        kind: z.enum(['subnet', 'vlan', 'area', 'note']),
        text: z.string().min(1),
        near: z.union([z.string(), z.tuple([z.number(), z.number()])]),
      }),
    )
    .optional(),
});

// ---------- Grammar packs (§5.3) ----------

export const CommandSignatureSchema = z.strictObject({
  pattern: z.string().min(1),
  enters: IosModeSchema.optional(),
  negatable: z.boolean().optional(),
  noPattern: z.string().min(1).optional(),
  atom: AtomIdSchema.optional(),
  models: z.array(DeviceModelSchema).min(1).optional(),
  aliasOf: z.string().min(1).optional(),
  rule: z
    .enum(['trunk-encapsulation-required', 'subif-encapsulation-required', 'stp-priority-step'])
    .optional(),
});

export const GrammarPackSchema = z.strictObject({
  id: z.string().regex(slug),
  modes: z.partialRecord(IosModeSchema, z.array(CommandSignatureSchema)),
  siblings: z.partialRecord(IosModeSchema, z.array(z.string().min(1))).optional(),
});

// ---------- Scenario sets (Joseph, 2026-10-23) ----------

/**
 * One problem worked through with several questions in a fixed order, so the learner compares
 * the commands that look at it back to back (e.g. which `show` command reveals what). The
 * questions are ordinary questions of the topic; they also appear in the normal sessions.
 */
export const ScenarioSchema = z.strictObject({
  /** `<topicId>.<slug>`, e.g. `ospf.no-neighbor`. */
  id: AtomIdSchema,
  topicId: TopicIdSchema,
  title: z.string().min(1),
  /** The situation, shown above every question of the set. */
  problem: LocalizedSchema,
  /** Question ids, asked in this order. */
  steps: z.array(z.string().min(1)).min(3),
  status: z.enum(['draft', 'review', 'published']),
});

export const ScenariosFileSchema = z.array(ScenarioSchema);

// ---------- Inferred types ----------

export type Localized = z.infer<typeof LocalizedSchema>;
export type ExamRef = z.infer<typeof ExamRefSchema>;
export type Topic = z.infer<typeof TopicSchema>;
export type CommandAtom = z.infer<typeof CommandAtomSchema>;
export type ParamSpec = z.infer<typeof ParamSpecSchema>;
export type CliContext = z.infer<typeof CliContextSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type QuestionType = Question['type'];
export type QuestionOf<T extends QuestionType> = Extract<Question, { type: T }>;
export type SubItem = z.infer<typeof SubItemSchema>;
export type Exhibit = z.infer<typeof ExhibitSchema>;
export type Misconception = z.infer<typeof MisconceptionSchema>;
export type Topology = z.infer<typeof TopologySchema>;
export type Scenario = z.infer<typeof ScenarioSchema>;
