// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  canonicalResponse,
  checkContent,
  gradeQuestion,
  loadContent,
  makeVariant,
  solutionLines,
  sourceFromFiles,
  type ContentBundle,
  type LabQuestion,
  type QuestionOf,
} from '@/core/content';

const json = import.meta.glob<unknown>('/content/**/*.json', { eager: true, import: 'default' });
const files = Object.entries(json).map(([path, data]) => ({ path: path.slice(1), data }));
const { bundle } = loadContent(sourceFromFiles(files));
const topologies = new Map(bundle.topologies.map((t) => [t.item.id, t.item]));

function lab(id: string): LabQuestion {
  const found = bundle.questions.find((q) => q.item.id === id);
  if (!found) throw new Error(`no ${id}`);
  return makeVariant(found.item as LabQuestion, 0).question;
}

const roas = lab('inter-vlan.roas-subif.lab.001');
const passive = lab('ospf.passive-interface.troubleshoot.001') as QuestionOf<'troubleshoot-lab'>;
const grade = (q: LabQuestion, r: Parameters<typeof gradeQuestion>[1]) =>
  gradeQuestion(q, r, { topologies });

describe('lab grading (state, not keystrokes)', () => {
  it('grades the model answer correct, task by task', () => {
    for (const q of [roas, passive]) {
      const r = grade(q, canonicalResponse(q));
      expect(r.outcome).toBe('correct');
      expect(Object.keys(r.parts!)).toEqual([
        ...q.tasks.map((t) => t.id),
        ...(q.type === 'troubleshoot-lab' && q.rootCause ? [q.rootCause.id] : []),
      ]);
    }
  });

  it('fails every task when nothing was typed', () => {
    const r = grade(roas, { type: 'config-lab', devices: {} });
    expect(r.outcome).toBe('incorrect');
    expect(Object.values(r.parts!).every((p) => p === 'incorrect')).toBe(true);
  });

  it('marks each task on its own: one device done, the other not', () => {
    const only = solutionLines(
      roas.tasks.filter((t) => t.solution.every((s) => s.device === 'SW1')),
    );
    const r = grade(roas, { type: 'config-lab', devices: only });
    expect(r.outcome).not.toBe('correct');
    expect(Object.values(r.parts!)).toContain('correct');
    expect(Object.values(r.parts!)).toContain('incorrect');
  });

  it('accepts another way of typing the same state', () => {
    // Abbreviations and a different order of the subinterfaces give the same end state.
    const devices = solutionLines(roas.tasks);
    const abbreviated = Object.fromEntries(
      Object.entries(devices).map(([d, lines]) => [
        d,
        lines.map((l) =>
          l
            .replace(/^interface /, 'int ')
            .replace(/^encapsulation dot1q/, 'encap dot1q')
            .replace(/^configure terminal$/, 'conf t'),
        ),
      ]),
    );
    expect(grade(roas, { type: 'config-lab', devices: abbreviated }).outcome).toBe('correct');
  });

  it('does not count lines typed before enable', () => {
    const devices = Object.fromEntries(
      Object.entries(solutionLines(roas.tasks)).map(([d, lines]) => [
        d,
        lines.filter((l) => l !== 'enable'),
      ]),
    );
    expect(grade(roas, { type: 'config-lab', devices }).outcome).toBe('incorrect');
  });

  it('grades the root cause of a troubleshoot lab as its own part', () => {
    const canonical = canonicalResponse(passive);
    if (canonical.type !== 'troubleshoot-lab' || !passive.rootCause) throw new Error('shape');
    const rc = passive.rootCause;
    if (rc.type !== 'mcq') throw new Error('the passive lab asks the root cause as an MCQ');
    const wrong = rc.options.find((o) => !rc.correct.includes(o.id))!.id;
    const r = grade(passive, { ...canonical, rootCause: { selected: [wrong] } });
    expect(r.parts![passive.rootCause.id]).toBe('incorrect');
    expect(r.outcome).not.toBe('correct');
  });
});

/** checkContent on a bundle that holds only this one (changed) lab. */
function check(q: LabQuestion) {
  const one: ContentBundle = {
    ...bundle,
    questions: [{ item: q, path: 'content/topics/x/questions/lab.json' }],
  };
  return checkContent(one, { variants: 1 })
    .issues.filter((i) => i.severity === 'error' && i.where.includes(q.id))
    .map((i) => i.message)
    .join('\n');
}

describe('content check of labs', () => {
  it('passes the real labs', () => {
    expect(check(roas)).toBe('');
    expect(check(passive)).toBe('');
  });

  it('reports a start-up configuration that does not run', () => {
    const q = structuredClone(roas);
    q.devices.SW1!.initialConfig.push('switchport mode trunkk');
    expect(check(q)).toMatch(/initialConfig: SW1/);
  });

  it('reports a solution line IOS would refuse', () => {
    const q = structuredClone(roas);
    q.tasks[0]!.solution[0]!.lines.push('ip address 10.0.0.1 255.255.255.0');
    expect(check(q)).toMatch(/solution line "ip address 10\.0\.0\.1 255\.255\.255\.0" is refused/);
  });

  it('reports a config lab task that passes before any change', () => {
    const q = structuredClone(roas);
    q.tasks[0]!.checks = [{ device: 'SW1', path: ['hostname'], op: 'eq', value: 'SW1' }];
    expect(check(q)).toMatch(/already passes before any change/);
  });

  it('reports a task the solution does not fix', () => {
    const q = structuredClone(roas);
    q.tasks[0]!.checks = [{ device: 'SW1', path: ['hostname'], op: 'eq', value: 'SW9' }];
    expect(check(q)).toMatch(/fails after the full solution/);
  });

  it('reports a device that is not in the topology', () => {
    const q = structuredClone(roas);
    q.devices.R9 = { model: 'isr2911', initialConfig: [] };
    expect(check(q)).toMatch(/device "R9" is not in topology/);
  });

  it('reports a stored output the lab can generate', () => {
    const q = structuredClone(passive);
    const d = Object.values(q.devices)[0]! as { outputs?: { command: string; lines: string[] }[] };
    d.outputs = [...(d.outputs ?? []), { command: 'show ip interface brief', lines: ['x'] }];
    expect(check(q)).toMatch(/generated from the lab state/);
  });
});

describe('troubleshoot labs accept any fix that restores the state', () => {
  const timers = lab('ospf.timers.troubleshoot.001') as QuestionOf<'troubleshoot-lab'>;
  const onR1 = (lines: string[]) => {
    const model = canonicalResponse(timers);
    if (model.type !== 'troubleshoot-lab') throw new Error('shape');
    return {
      ...model,
      devices: { R1: ['enable', 'configure terminal', 'interface g0/0', ...lines, 'end'] },
    };
  };

  it('OSPF timers: matching R2 from R1 is correct too', () => {
    expect(grade(timers, canonicalResponse(timers)).outcome).toBe('correct');
    expect(grade(timers, onR1(['ip ospf hello-interval 5'])).outcome).toBe('correct');
    expect(
      grade(timers, onR1(['ip ospf hello-interval 5', 'ip ospf dead-interval 20'])).outcome,
    ).toBe('correct');
  });

  it('OSPF timers: a change that leaves the timers different is still wrong', () => {
    expect(grade(timers, onR1(['ip ospf dead-interval 20'])).outcome).not.toBe('correct');
    expect(grade(timers, onR1(['ip ospf hello-interval 10'])).outcome).not.toBe('correct');
  });
});
