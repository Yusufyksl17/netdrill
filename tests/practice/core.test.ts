import { describe, expect, it } from 'vitest';
import {
  buildSession,
  mixTypes,
  requeue,
  teachFirst,
  type SessionCandidate,
} from '@/core/practice/session';
import { buildChips, chipsToInput, NEWLINE } from '@/core/practice/tokens';
import { orderMarks } from '@/core/practice/orderMarks';
import { syntaxHint } from '@/core/practice/hint';
import { rateAnswer } from '@/core/srs/rating';
import { basicStats, localDate, solvedQuestions, type AttemptLike } from '@/core/stats/stats';

const cand = (id: string, type: string, level: number, seen = 0): SessionCandidate => ({
  id,
  type,
  level,
  atoms: [`t.${id}`],
  seen,
});

const POOL = [
  cand('a', 'mcq', 1),
  cand('b', 'mcq', 1),
  cand('c', 'mcq', 1),
  cand('d', 'match', 1),
  cand('e', 'fill-blank', 2),
  cand('f', 'order-lines', 2),
  cand('g', 'type-command', 3),
  cand('h', 'type-command', 3),
];

describe('buildSession (spec §3.6)', () => {
  it('returns the requested length and is deterministic for a seed', () => {
    const one = buildSession(POOL, { length: 5, seed: 42 });
    expect(one).toHaveLength(5);
    expect(buildSession(POOL, { length: 5, seed: 42 })).toEqual(one);
  });

  it('mixes question types: a short session has several types, typing included', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const ids = buildSession(POOL, { length: 5, seed }).map((i) => i.questionId);
      const types = new Set(ids.map((id) => POOL.find((c) => c.id === id)!.type));
      expect(types.size).toBeGreaterThanOrEqual(4);
      expect(types.has('type-command')).toBe(true);
    }
  });

  it('puts easier levels first', () => {
    const levels = buildSession(POOL, { length: 8, seed: 7 }).map(
      (i) => POOL.find((c) => c.id === i.questionId)!.level,
    );
    expect(levels[0]).toBe(1);
    expect(levels.at(-1)).toBe(3);
  });

  it('prefers templates seen less often', () => {
    const pool = [cand('old', 'mcq', 1, 9), cand('new', 'mcq', 1, 0)];
    expect(buildSession(pool, { length: 1, seed: 3 })[0]!.questionId).toBe('new');
  });

  it('repeats templates with new variants when the topic is small', () => {
    const pool = ['w', 'x', 'y', 'z'].map((id) => cand(id, 'mcq', 1));
    const items = buildSession(pool, { length: 12, seed: 1 });
    expect(items).toHaveLength(12);
    const xs = items.filter((i) => i.questionId === 'x');
    expect(xs).toHaveLength(3);
    expect(new Set(xs.map((i) => i.variant)).size).toBe(3);
  });

  it('never asks one template back to back (D-QA-07)', () => {
    // Joseph's cli-basics Commands session: 14 typing templates, one with parameters, 40 asked.
    const pool = Array.from({ length: 14 }, (_, n) => ({
      ...cand(`t${n}`, 'type-command', 1 + (n % 3)),
      varies: n === 0,
    }));
    for (const seed of [1, 2, 3, 4, 5]) {
      const ids = buildSession(pool, { length: 40, seed }).map((i) => i.questionId);
      expect(ids.filter((id) => id === 't0').length).toBeLessThanOrEqual(3);
      expect(ids.length).toBeLessThanOrEqual(16);
      ids.forEach((id, i) => expect(ids.slice(i + 1, i + 4)).not.toContain(id));
    }
  });

  it('never repeats a template without parameters', () => {
    const pool = [
      { ...cand('fixed', 'exhibit', 5), varies: false },
      { ...cand('other', 'exhibit', 5), varies: false },
    ];
    const items = buildSession(pool, { length: 10, seed: 4 });
    expect(items.map((i) => i.questionId).sort()).toEqual(['fixed', 'other']);
    // `p` repeats, but only with two other questions between its copies (D-QA-07).
    const mixed = buildSession([...pool, cand('p', 'mcq', 1)], { length: 5, seed: 4 });
    expect(mixed).toHaveLength(4);
    expect(mixed.filter((i) => i.questionId === 'fixed')).toHaveLength(1);
  });

  it('can be limited to question types (Commands / Quiz)', () => {
    const items = buildSession(POOL, { length: 6, seed: 2, types: ['type-command'] });
    expect(items).toHaveLength(6);
    expect(new Set(items.map((i) => i.questionId))).toEqual(new Set(['g', 'h']));
    const quiz = buildSession(POOL, { length: 6, seed: 2, types: ['mcq', 'match'] });
    expect(quiz.every((i) => ['a', 'b', 'c', 'd'].includes(i.questionId))).toBe(true);
  });

  it('can be limited to one atom', () => {
    const items = buildSession(POOL, { length: 3, seed: 1, atom: 't.g' });
    expect(items.every((i) => i.questionId === 'g')).toBe(true);
    expect(buildSession(POOL, { length: 3, seed: 1, atom: 'nope' })).toEqual([]);
  });

  it('asks only the unsolved questions, once each, while some are left (D-QA-11)', () => {
    // Joseph: the topic said 5 left, the session counted 1/20.
    const pool = Array.from({ length: 23 }, (_, i) => ({
      ...cand(`q${i}`, i % 2 ? 'mcq' : 'match', 1, i < 18 ? 1 : 0),
      varies: true,
      solved: i < 18,
    }));
    for (const seed of [1, 2, 3]) {
      const ids = buildSession(pool, { length: 20, seed }).map((i) => i.questionId);
      expect(ids.sort()).toEqual(['q18', 'q19', 'q20', 'q21', 'q22']);
    }
    // All solved: a normal review session of the chosen length.
    const done = pool.map((c) => ({ ...c, solved: true }));
    expect(buildSession(done, { length: 20, seed: 1 })).toHaveLength(20);
  });
});

describe('teachFirst (D-QA-08)', () => {
  it('asks the question that teaches a command before one that needs it', () => {
    const net = { ...cand('net', 'type-command', 3), needs: ['t.start'] };
    const start = { ...cand('start', 'type-command', 3), atoms: ['t.start'] };
    const ids = teachFirst([cand('a', 'mcq', 1), net, cand('b', 'mcq', 1), start]).map((c) => c.id);
    expect(ids).toEqual(['a', 'start', 'net', 'b']);
  });

  it('leaves the order alone when the command is taught earlier or not at all', () => {
    const net = { ...cand('net', 'type-command', 3), needs: ['t.start'] };
    const start = { ...cand('start', 'type-command', 3), atoms: ['t.start'] };
    expect(teachFirst([start, net]).map((c) => c.id)).toEqual(['start', 'net']);
    expect(teachFirst([net, cand('a', 'mcq', 1)]).map((c) => c.id)).toEqual(['net', 'a']);
  });

  it('stops on circular needs', () => {
    const x = { ...cand('x', 'mcq', 1), needs: ['t.y'] };
    const y = { ...cand('y', 'mcq', 1), needs: ['t.x'] };
    expect(
      teachFirst([x, y])
        .map((c) => c.id)
        .sort(),
    ).toEqual(['x', 'y']);
  });

  it('applies inside buildSession', () => {
    const pool = [
      { ...cand('net', 'type-command', 1), needs: ['t.start'] },
      { ...cand('start', 'type-command', 3), atoms: ['t.start'] },
    ];
    for (const seed of [1, 2, 3])
      expect(buildSession(pool, { length: 2, seed }).map((i) => i.questionId)).toEqual([
        'start',
        'net',
      ]);
  });
});

describe('mixTypes', () => {
  it('never puts the same type three times in a row when it can avoid it', () => {
    const mixed = mixTypes([
      { type: 'a' },
      { type: 'a' },
      { type: 'a' },
      { type: 'b' },
      { type: 'a' },
      { type: 'b' },
    ]).map((x) => x.type);
    expect(mixed.join('')).not.toContain('aaa');
    expect(mixed).toHaveLength(6);
  });
});

describe('requeue (relearning step, spec §3.6)', () => {
  const queue = Array.from({ length: 10 }, (_, i) => ({ questionId: `q${i}`, variant: i }));

  it('re-asks a wrong item at the end of the session, with a new variant', () => {
    const next = requeue(queue, 2);
    expect(next).toHaveLength(11);
    expect(next.at(-1)).toMatchObject({ questionId: 'q2', relearn: true, variant: 3, tries: 1 });
  });

  it('re-asks again when wrong again, at most twice', () => {
    const once = requeue(queue, 0);
    const twice = requeue(once, once.length - 1);
    expect(twice.at(-1)).toMatchObject({ questionId: 'q0', tries: 2 });
    expect(requeue(twice, twice.length - 1)).toBe(twice);
  });
});

describe('token builder', () => {
  it('has every answer word, line breaks and 3–6 distractors', () => {
    const chips = buildChips(
      ['vlan 10', 'name SALES'],
      ['interface', 'mode', 'trunk', 'vlan', 'x', 'y', 'z', 'w'],
      5,
    );
    const texts = chips.map((c) => c.text);
    for (const w of ['vlan', '10', 'name', 'SALES', NEWLINE]) expect(texts).toContain(w);
    const extra = texts.filter((t) => !['vlan', '10', 'name', 'SALES', NEWLINE].includes(t));
    expect(extra.length).toBeGreaterThanOrEqual(3);
    expect(extra.length).toBeLessThanOrEqual(6);
    // Words of the answer are never used as distractors.
    expect(texts.filter((t) => t === 'vlan')).toHaveLength(1);
  });

  it('turns chips back into answer lines', () => {
    const chip = (text: string) => ({ id: text, text });
    expect(chipsToInput(['vlan', '10', NEWLINE, 'name', 'HR'].map(chip))).toBe('vlan 10\nname HR');
    expect(chipsToInput(['vlan', NEWLINE].map(chip))).toBe('vlan');
    expect(chipsToInput([])).toBe('');
  });
});

describe('rating (spec §6.2)', () => {
  it('maps outcomes and help to FSRS ratings', () => {
    expect(rateAnswer({ outcome: 'incorrect', assisted: false, answerMode: 'typed' })).toBe(1);
    expect(rateAnswer({ outcome: 'partial', assisted: false, answerMode: 'typed' })).toBe(2);
    expect(rateAnswer({ outcome: 'correct', assisted: true, answerMode: 'typed' })).toBe(2);
    expect(
      rateAnswer({ outcome: 'correct', assisted: false, answerMode: 'typed', durationMs: 20_000 }),
    ).toBe(3);
    expect(
      rateAnswer({ outcome: 'correct', assisted: false, answerMode: 'typed', durationMs: 4_000 }),
    ).toBe(4);
    expect(
      rateAnswer({ outcome: 'correct', assisted: false, answerMode: 'choice', durationMs: 1_000 }),
    ).toBe(3);
  });
});

describe('basic stats', () => {
  const now = new Date('2026-10-16T12:00:00');
  const at = (daysAgo: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString();
  };
  const attempts: AttemptLike[] = [
    { questionId: 'vlans.a.mcq.001', answeredAt: at(0), outcome: 'correct', answerMode: 'choice' },
    {
      questionId: 'vlans.a.type.001',
      answeredAt: at(0),
      outcome: 'incorrect',
      answerMode: 'typed',
    },
    {
      questionId: 'vlans.a.type.001',
      answeredAt: at(1),
      outcome: 'incorrect',
      answerMode: 'typed',
    },
    {
      questionId: 'trunking.b.mcq.001',
      answeredAt: at(3),
      outcome: 'correct',
      answerMode: 'choice',
    },
    {
      questionId: 'trunking.b.mcq.001',
      answeredAt: at(10),
      outcome: 'correct',
      answerMode: 'choice',
    },
  ];
  const atoms = (id: string) => [id.split('.').slice(0, 2).join('.')];
  const stats = basicStats(attempts, atoms, now);

  it('counts totals, today, topics and answer modes', () => {
    expect(stats.total).toEqual({ answered: 5, correct: 3, accuracy: 0.6 });
    expect(stats.today.answered).toBe(2);
    expect(stats.byTopic.vlans).toMatchObject({ answered: 3, correct: 1 });
    expect(stats.byMode.typed).toMatchObject({ answered: 2, correct: 0 });
  });

  it('lists the last 7 days, oldest first, ending today', () => {
    expect(stats.last7Days).toHaveLength(7);
    expect(stats.last7Days.at(-1)).toEqual({ date: localDate(now), answered: 2 });
    expect(stats.last7Days.reduce((n, d) => n + d.answered, 0)).toBe(4);
  });

  it('counts a question as solved once it was answered correctly', () => {
    expect(solvedQuestions(attempts)).toEqual(new Set(['vlans.a.mcq.001', 'trunking.b.mcq.001']));
  });

  it('finds the weakest atoms', () => {
    expect(stats.weakestAtoms.map((w) => w.atom)).toEqual(['vlans.a']);
  });
});

describe('order-lines marks', () => {
  const q = { lines: ['vlan 10', 'name HR', 'interface f0/1', 'switchport mode access'] };

  it('marks the lines in a right place and lists the missing ones', () => {
    const r = orderMarks(q, ['vlan 10', 'name HR', 'interface f0/1', 'switchport mode trunk']);
    expect(r.placed).toEqual([true, true, true, false]);
    expect(r.expected[3]).toBe('switchport mode access');
    expect(r.missing).toEqual(['switchport mode access']);
  });

  it('accepts any block order when blockOrder is any', () => {
    const blocks = {
      ...q,
      blocks: [
        [0, 1],
        [2, 3],
      ],
      blockOrder: 'any' as const,
    };
    const r = orderMarks(blocks, [
      'interface f0/1',
      'switchport mode access',
      'vlan 10',
      'name HR',
    ]);
    expect(r.placed).toEqual([true, true, true, true]);
    expect(r.missing).toEqual([]);
  });

  it('marks swapped lines', () => {
    expect(
      orderMarks(q, ['name HR', 'vlan 10', 'interface f0/1', 'switchport mode access']).placed,
    ).toEqual([false, false, true, true]);
  });
});

describe('syntaxHint (fallback hint)', () => {
  it('shows patterns with arguments and hides commands without them', () => {
    expect(syntaxHint([{ syntax: 'vlan <vlan-id>' }, { syntax: 'name <word>' }])).toBe(
      'Pattern: `vlan <vlan-id>`, then `name <word>`',
    );
    expect(syntaxHint([{ syntax: 'show vlan brief' }])).toBe('Pattern: `show …`');
    expect(syntaxHint([{ syntax: 'disable' }])).toBe('Pattern: `d…`');
    expect(syntaxHint([{}])).toBeUndefined();
  });
});
