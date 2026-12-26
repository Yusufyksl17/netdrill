// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { checkContent, loadContent, type ContentSource } from '@/core/content';
import { GRAMMAR_PACKS } from '@/core/engine';
import misconceptions from '../../content/misconceptions.json';
import topics from '../../content/topics.json';

const atom = (id: string, extra: Record<string, unknown> = {}) => ({
  id: `vlans.${id}`,
  topicId: 'vlans',
  kind: 'fact',
  title: id,
  purpose: { en: id },
  ...extra,
});

const question = (extra: Record<string, unknown>) => ({
  rev: 1,
  topicId: 'vlans',
  atoms: ['vlans.vlan'],
  level: 3,
  skill: 'config',
  difficulty: 1,
  explanation: { en: 'x' },
  status: 'review',
  ...extra,
});

const typeQ = (extra: Record<string, unknown> = {}) =>
  question({
    id: 'vlans.vlan.type.001',
    type: 'type-command',
    stem: 'Create VLAN {vid}',
    params: { vid: { kind: 'vlanId' } },
    context: { device: 'SW1', mode: 'global', prompt: 'SW1(config)#', model: 'c2960' },
    answer: { lines: ['vlan {vid}'], order: 'strict' },
    ...extra,
  });

/** Real topics, misconceptions and grammar; atoms and questions from the test. */
function source(atoms: unknown[], questions: unknown[]): ContentSource {
  return {
    topics: { path: 'content/topics.json', data: topics },
    misconceptions: { path: 'content/misconceptions.json', data: misconceptions },
    grammar: GRAMMAR_PACKS.map((data, i) => ({ path: `content/grammar/${i}.json`, data })),
    topologies: [],
    atoms: [{ path: 'content/topics/vlans/atoms.json', data: atoms }],
    questions: [{ path: 'content/topics/vlans/questions/q.json', data: questions }],
  };
}

const vlanAtom = atom('vlan', {
  kind: 'config',
  mode: 'global',
  syntax: 'vlan <vlan-id>',
  example: 'vlan 10',
});

function run(atoms: unknown[], questions: unknown[]) {
  const { bundle, issues } = loadContent(source(atoms, questions));
  const report = checkContent(bundle, { variants: 10 });
  return { issues: [...issues, ...report.issues], report };
}

const errors = (r: ReturnType<typeof run>) =>
  r.issues.filter((i) => i.severity === 'error').map((i) => `${i.where}: ${i.message}`);

describe('content check', () => {
  it('passes a valid question and grades 10 variants', () => {
    const r = run([vlanAtom], [typeQ()]);
    expect(errors(r)).toEqual([
      // Only the grammar atoms of the vlans topic that this small test does not define.
      ...errors(r).filter((e) => e.includes('unknown atom "vlans.')),
    ]);
    expect(r.report.variantsChecked).toBe(10);
  });

  it('checks that every scenario step is a question of its topic', () => {
    const src = source([vlanAtom], [typeQ()]);
    const scenario = (steps: string[]) => ({
      id: 'vlans.demo',
      topicId: 'vlans',
      title: 'Demo',
      problem: { en: 'x' },
      steps,
      status: 'review',
    });
    src.scenarios = [
      {
        path: 'content/topics/vlans/scenarios.json',
        data: [scenario(['vlans.vlan.type.001', 'vlans.vlan.type.001', 'vlans.nope.type.001'])],
      },
    ];
    const { bundle, issues } = loadContent(src);
    expect(bundle.scenarios).toHaveLength(1);
    expect(issues.map((i) => i.message)).toContain('step "vlans.nope.type.001" is not a question');
  });

  it('requires a scenarioOnly question to be a step of a scenario set (D-UX-09)', () => {
    const { issues } = loadContent(source([vlanAtom], [typeQ({ scenarioOnly: true })]));
    expect(issues.map((i) => i.message)).toContain(
      'scenarioOnly question is not a step of any scenario set',
    );
  });

  it('warns about atoms that cannot be practised or mastered', () => {
    const accessAtom = atom('access', {
      kind: 'config',
      mode: 'config-if',
      syntax: 'switchport mode access',
      example: 'switchport mode access',
    });
    const r = run(
      [vlanAtom, accessAtom, atom('fact')],
      [
        typeQ(),
        typeQ({
          id: 'vlans.access.type.001',
          atoms: ['vlans.access'],
          level: 2,
          stem: 'Make it an access port',
          params: undefined,
          context: { device: 'SW1', mode: 'config-if', prompt: 'SW1(config-if)#', model: 'c2960' },
          answer: { lines: ['switchport mode access'], order: 'strict' },
        }),
      ],
    );
    const warnings = r.issues
      .filter((i) => i.severity === 'warning')
      .map((i) => `${i.where}: ${i.message}`)
      .join('\n');
    expect(warnings).toMatch(/vlans\.fact\]: no question practises this atom/);
    expect(warnings).toMatch(/vlans\.access\]: command atom without a level-3/);
    expect(warnings).not.toMatch(/vlans\.vlan\]: (no question|command atom)/);
  });

  it('needs the way into a sub-mode for a typing question that starts at SW1>', () => {
    const accessAtom = atom('access', {
      kind: 'config',
      mode: 'config-if',
      syntax: 'switchport mode access',
      example: 'switchport mode access',
    });
    const sub = (context: Record<string, unknown>) =>
      typeQ({
        id: 'vlans.access.type.001',
        atoms: ['vlans.access'],
        params: undefined,
        stem: 'Make Fa0/1 an access port',
        context: {
          device: 'SW1',
          mode: 'config-if',
          prompt: 'SW1(config-if)#',
          model: 'c2960',
          ...context,
        },
        answer: { lines: ['switchport mode access'], order: 'strict' },
      });
    expect(errors(run([vlanAtom, accessAtom], [sub({})])).join('\n')).toMatch(
      /context needs "enter"/,
    );
    expect(errors(run([vlanAtom, accessAtom], [sub({ enter: ['vlan 5'] })])).join('\n')).toMatch(
      /path to the answer ends in config-vlan/,
    );
    const ok = errors(run([vlanAtom, accessAtom], [sub({ enter: ['interface f0/1'] })]));
    expect(ok.filter((e) => e.includes('vlans.access.type.001'))).toEqual([]);
  });

  it('reports schema errors with the item id', () => {
    const r = run([vlanAtom], [typeQ({ level: 9 })]);
    expect(errors(r).some((e) => e.includes('[vlans.vlan.type.001]') && e.includes('level'))).toBe(
      true,
    );
  });

  it('reports an answer that does not grade itself correct', () => {
    const r = run(
      [vlanAtom],
      [typeQ({ answer: { lines: ['vlan {vid}', 'nmae X'], order: 'strict' } })],
    );
    expect(errors(r).some((e) => /variant 0: .*does not parse/.test(e))).toBe(true);
  });

  it('reports ids, links and placeholders', () => {
    const r = run(
      [vlanAtom, atom('dup'), atom('dup')],
      [
        typeQ({
          id: 'vlans.vlan.mcq.001',
          atoms: ['vlans.nope'],
          misconceptions: ['M-NOPE'],
          stem: 'VLAN {other}',
        }),
        typeQ({ context: { device: 'SW1', mode: 'global', prompt: 'SW1#' } }),
      ],
    );
    const e = errors(r).join('\n');
    expect(e).toMatch(/vlans\.dup: duplicate atom id/);
    expect(e).toMatch(/id kind must be "type"/);
    expect(e).toMatch(/unknown atom "vlans.nope"/);
    expect(e).toMatch(/unknown misconception "M-NOPE"/);
    expect(e).toMatch(/placeholder \{other\} has no param/);
    expect(e).toMatch(/context.prompt should be "SW1\(config\)#"/);
  });

  it('checks choice questions', () => {
    const mcq = question({
      id: 'vlans.vlan.mcq.001',
      type: 'mcq',
      level: 1,
      stem: 'Pick',
      options: [
        { id: 'a', text: 'A' },
        { id: 'a', text: 'A' },
        { id: 'c', text: 'C' },
      ],
      correct: ['a', 'z'],
      optionFeedback: { q: { en: 'x' } },
    });
    const e = errors(run([vlanAtom], [mcq])).join('\n');
    expect(e).toMatch(/duplicate option id "a"/);
    expect(e).toMatch(/duplicate option text "A"/);
    expect(e).toMatch(/has 2 correct options, expected 1/);
    expect(e).toMatch(/correct option "z" does not exist/);
    expect(e).toMatch(/optionFeedback for unknown option "q"/);
  });

  it('checks atom examples against the engine and verifyWith links', () => {
    const r = run(
      [
        vlanAtom,
        atom('bad', {
          kind: 'config',
          mode: 'global',
          syntax: 'x',
          example: 'vlan banana',
          verifyWith: ['vlans.vlan'],
        }),
      ],
      [],
    );
    const e = errors(r).join('\n');
    expect(e).toMatch(/example "vlan banana" does not parse in global/);
    expect(e).toMatch(/verifyWith "vlans.vlan" is not a verify atom/);
  });

  it('checks fill-blank and order-lines lines against the engine', () => {
    const fill = question({
      id: 'vlans.vlan.fill.001',
      type: 'fill-blank',
      level: 2,
      stem: 'Fill',
      context: { device: 'SW1', mode: 'global', prompt: 'SW1(config)#', model: 'c2960' },
      template: ['vlan {{1}}'],
      blanks: { '1': { accept: ['banana'], choices: ['apple', 'pear'] } },
    });
    const order = question({
      id: 'vlans.vlan.order.001',
      type: 'order-lines',
      level: 2,
      stem: 'Order',
      context: { device: 'SW1', mode: 'global', prompt: 'SW1(config)#', model: 'c2960' },
      lines: ['vlan 10', 'name X'],
      blocks: [[0, 2]],
      distractors: ['name X'],
    });
    const e = errors(run([vlanAtom], [fill, order])).join('\n');
    expect(e).toMatch(/choices must include accept\[0\]/);
    expect(e).toMatch(/line "vlan banana" does not parse/);
    expect(e).toMatch(/must list consecutive lines/);
    expect(e).toMatch(/distractor "name X" is also a line/);
  });
});
