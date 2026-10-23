// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  canonicalResponse,
  commandStart,
  pathLines,
  gradeQuestion,
  QuestionSchema,
  type GradableType,
  type QuestionOf,
} from '@/core/content';

const base = {
  rev: 1,
  topicId: 'trunking',
  atoms: ['trunking.native'],
  level: 1,
  skill: 'config',
  difficulty: 1,
  explanation: { en: 'Because.' },
  status: 'review',
};

function q<T extends GradableType>(fields: Record<string, unknown>): QuestionOf<T> {
  return QuestionSchema.parse({ ...base, ...fields }) as QuestionOf<T>;
}

const mcq = q<'mcq'>({
  id: 'trunking.native.mcq.001',
  type: 'mcq',
  stem: 'Pick b',
  options: [
    { id: 'a', text: 'A' },
    { id: 'b', text: 'B' },
    { id: 'c', text: 'C' },
  ],
  correct: ['b'],
});

const multi = q<'multi-select'>({
  id: 'trunking.native.multi.001',
  type: 'multi-select',
  stem: 'Pick a and b',
  selectCount: 2,
  options: [
    { id: 'a', text: 'A' },
    { id: 'b', text: 'B' },
    { id: 'c', text: 'C' },
  ],
  correct: ['a', 'b'],
});

const sw = { device: 'SW1', mode: 'config-if', prompt: 'SW1(config-if)#', model: 'c2960' };

describe('choice questions', () => {
  it('grades a single answer', () => {
    expect(gradeQuestion(mcq, { type: 'mcq', selected: ['b'] }).outcome).toBe('correct');
    expect(gradeQuestion(mcq, { type: 'mcq', selected: ['a'] }).outcome).toBe('incorrect');
    expect(gradeQuestion(mcq, { type: 'mcq', selected: ['a', 'b'] }).outcome).toBe('incorrect');
  });

  it('grades "choose two" as the spec says', () => {
    const g = (selected: string[]) =>
      gradeQuestion(multi, { type: 'multi-select', selected }).outcome;
    expect(g(['a', 'b'])).toBe('correct');
    expect(g(['a'])).toBe('partial');
    expect(g(['a', 'c'])).toBe('incorrect');
    expect(g([])).toBe('incorrect');
  });
});

describe('match', () => {
  const match = q<'match'>({
    id: 'trunking.native.match.001',
    type: 'match',
    stem: 'Match',
    pairs: [
      { left: '1', right: 'one' },
      { left: '2', right: 'two' },
      { left: '3', right: 'three' },
    ],
  });
  it('is correct only when every pair matches', () => {
    expect(gradeQuestion(match, canonicalResponse(match)).outcome).toBe('correct');
    const r = gradeQuestion(match, {
      type: 'match',
      pairs: { '1': 'one', '2': 'three', '3': 'two' },
    });
    expect(r.outcome).toBe('partial');
    expect(r.parts).toEqual({ '1': 'correct', '2': 'incorrect', '3': 'incorrect' });
  });
});

describe('fill-blank', () => {
  const fill = q<'fill-blank'>({
    id: 'trunking.native.fill.001',
    type: 'fill-blank',
    stem: 'Fill',
    context: sw,
    template: ['switchport {{1}} native vlan {{2}}'],
    blanks: { '1': { accept: ['trunk'] }, '2': { accept: ['99'] } },
  });
  const g = (blanks: Record<string, string>) => gradeQuestion(fill, { type: 'fill-blank', blanks });

  it('accepts abbreviations through the normaliser', () => {
    expect(g({ '1': 'tr', '2': '99' }).outcome).toBe('correct');
    expect(g({ '1': 'TRUNK', '2': ' 99 ' }).outcome).toBe('correct');
  });
  it('grades each blank on its own', () => {
    const r = g({ '1': 'trunk', '2': '98' });
    expect(r.outcome).toBe('partial');
    expect(r.parts).toEqual({ '1': 'correct', '2': 'incorrect' });
    expect(g({ '1': 'access', '2': '' }).outcome).toBe('incorrect');
  });
  it('asks for the exact text when exact is set', () => {
    const exact = q<'fill-blank'>({
      ...fill,
      blanks: { '1': { accept: ['trunk'], exact: true }, '2': { accept: ['99'] } },
    });
    expect(
      gradeQuestion(exact, { type: 'fill-blank', blanks: { '1': 'tr', '2': '99' } }).outcome,
    ).toBe('partial');
  });
});

describe('order-lines', () => {
  const order = q<'order-lines'>({
    id: 'trunking.native.order.001',
    type: 'order-lines',
    stem: 'Order',
    lines: ['a1', 'a2', 'b1', 'b2', 'c'],
    blocks: [
      [0, 1],
      [2, 3],
    ],
    blockOrder: 'any',
    distractors: ['x'],
  });
  const g = (lines: string[]) => gradeQuestion(order, { type: 'order-lines', lines });

  it('lets blocks move but keeps each block together and in order', () => {
    expect(g(['a1', 'a2', 'b1', 'b2', 'c']).outcome).toBe('correct');
    expect(g(['c', 'b1', 'b2', 'a1', 'a2']).outcome).toBe('correct');
    expect(g(['a1', 'b1', 'a2', 'b2', 'c'])).toEqual({ outcome: 'partial', reason: 'order' });
    expect(g(['a2', 'a1', 'b1', 'b2', 'c']).outcome).toBe('partial');
  });
  it('rejects distractors and missing lines', () => {
    expect(g(['a1', 'a2', 'b1', 'b2', 'c', 'x'])).toEqual({
      outcome: 'incorrect',
      reason: 'distractor',
    });
    expect(g(['a1', 'a2', 'b1', 'b2'])).toEqual({
      outcome: 'incorrect',
      reason: 'missing-or-extra',
    });
  });
  it('needs the exact order when blockOrder is strict', () => {
    const strict = q<'order-lines'>({ ...order, blocks: undefined, blockOrder: 'strict' });
    expect(
      gradeQuestion(strict, { type: 'order-lines', lines: ['a1', 'a2', 'b1', 'b2', 'c'] }).outcome,
    ).toBe('correct');
    expect(
      gradeQuestion(strict, { type: 'order-lines', lines: ['a2', 'a1', 'b1', 'b2', 'c'] }).outcome,
    ).toBe('partial');
  });
});

describe('type-command', () => {
  const type = q<'type-command'>({
    id: 'trunking.native.type.001',
    type: 'type-command',
    stem: 'Add VLAN 30',
    context: { ...sw, from: 'config-if' },
    answer: { lines: ['switchport trunk allowed vlan add 30'], order: 'strict' },
  });
  it('uses the engine grader', () => {
    expect(gradeQuestion(type, { type: 'type-command', input: 'sw tr al vl add 30' }).outcome).toBe(
      'correct',
    );
    const wrong = gradeQuestion(type, {
      type: 'type-command',
      input: 'switchport trunk allowed vlan 30',
    });
    expect(wrong.outcome).toBe('incorrect');
    expect(wrong.command?.misconceptionIds).toContain('M-ALLOWED-OVERWRITE');
  });
  it('rejects a response of another type', () => {
    expect(() => gradeQuestion(type, { type: 'mcq', selected: [] })).toThrow(/cannot answer/);
  });

  describe('starting at the user EXEC prompt (D-CMD-01)', () => {
    const fromStart = q<'type-command'>({
      id: 'trunking.native.type.002',
      type: 'type-command',
      stem: 'On G0/1 of SW1, add VLAN 30',
      context: { ...sw, enter: ['interface g0/1'] },
      answer: { lines: ['switchport trunk allowed vlan add 30'], order: 'strict' },
    });
    const show = q<'type-command'>({
      id: 'trunking.native.type.003',
      type: 'type-command',
      stem: 'List the trunks',
      context: { device: 'SW1', mode: 'priv-exec', prompt: 'SW1#', model: 'c2960' },
      answer: { lines: ['show interfaces trunk'], order: 'strict' },
    });
    const grade = (question: typeof type, input: string) =>
      gradeQuestion(question, { type: 'type-command', input });

    it('starts at SW1> and shows the way in as part of the answer', () => {
      expect(commandStart(fromStart.context as never)).toEqual({
        hostname: 'SW1',
        mode: 'user-exec',
      });
      expect(pathLines(fromStart.context as never)).toEqual([
        'enable',
        'configure terminal',
        'interface g0/1',
      ]);
      expect(canonicalResponse(fromStart)).toEqual({
        type: 'type-command',
        input: 'enable\nconfigure terminal\ninterface g0/1\nswitchport trunk allowed vlan add 30',
      });
    });

    it('needs the answer to run on the right interface, however the learner got there', () => {
      expect(grade(fromStart, 'en\nconf t\nint g0/1\nsw tr al vl add 30').outcome).toBe('correct');
      expect(
        grade(fromStart, 'en\nconf t\nint g0/2\nexit\nint gi0/1\nsw tr al vl add 30').outcome,
      ).toBe('correct');
      expect(grade(fromStart, 'en\nconf t\nint g0/2\nsw tr al vl add 30').outcome).toBe(
        'incorrect',
      );
    });

    it('fails a command typed in the wrong mode with the IOS message', () => {
      const r = grade(fromStart, 'switchport trunk allowed vlan add 30');
      expect(r.outcome).toBe('incorrect');
      expect(r.command?.iosMessage?.text).toMatch(
        /interface configuration mode; you are in user EXEC/,
      );
      expect(grade(fromStart, 'en\nsw tr al vl add 30').outcome).toBe('incorrect');
    });

    it('does not need enable for a show command that runs in user EXEC', () => {
      expect(grade(show, 'show interfaces trunk').outcome).toBe('correct');
      expect(grade(show, 'en\nsh int trunk').outcome).toBe('correct');
    });
  });
});

describe('exhibit', () => {
  const exhibit = q<'exhibit'>({
    id: 'trunking.native.exhibit.001',
    type: 'exhibit',
    stem: 'Look',
    exhibits: [{ id: 'e1', kind: 'config', device: 'SW1', lines: ['x'], source: 'authored' }],
    items: [
      {
        id: 'i1',
        type: 'mcq',
        stem: 'Pick a',
        options: [
          { id: 'a', text: 'A' },
          { id: 'b', text: 'B' },
          { id: 'c', text: 'C' },
        ],
        correct: ['a'],
      },
      { id: 'i2', type: 'short-answer', stem: 'RID?', accept: ['2.2.2.2'] },
    ],
  });
  it('grades every sub-item', () => {
    expect(gradeQuestion(exhibit, canonicalResponse(exhibit)).outcome).toBe('correct');
    const r = gradeQuestion(exhibit, {
      type: 'exhibit',
      items: { i1: { selected: ['b'] }, i2: { text: ' 2.2.2.2 ' } },
    });
    expect(r.outcome).toBe('partial');
    expect(r.parts).toEqual({ i1: 'incorrect', i2: 'correct' });
  });
});
