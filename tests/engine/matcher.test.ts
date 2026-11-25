import { describe, expect, it } from 'vitest';
import {
  defaultGrammar,
  ERROR_FEEDBACK,
  grade,
  type CommandAnswer,
  type GradeInput,
} from '@/core/engine';

const opts = { grammar: defaultGrammar(), model: 'c2960' as const };
const atGlobal = { hostname: 'SW1', mode: 'global' as const };
const atIf = { hostname: 'SW1', mode: 'config-if' as const, context: 'GigabitEthernet0/1' };

function check(input: string, answer: CommandAnswer, start: GradeInput['start'] = atGlobal) {
  return grade({ input, start, answer }, opts);
}

// Spec App. B.6: create VLAN {vid} and name it {vname} (params filled in).
const vlanAnswer: CommandAnswer = {
  lines: ['vlan 42', 'name SALES'],
  order: 'mode-aware',
  allowExtra: 'navigation',
  nameCase: 'insensitive',
};

describe('matcher (spec §5.5)', () => {
  it('accepts the canonical answer', () => {
    expect(check('vlan 42\nname SALES', vlanAnswer).outcome).toBe('correct');
  });

  it('accepts abbreviations, pasted prompts, navigation and name case', () => {
    const r = check('SW1(config)# vla 42\nSW1(config-vlan)# na sales\nexit', vlanAnswer);
    expect(r.outcome).toBe('correct');
    expect(r.normalizedInput).toEqual(['vlan 42', 'name sales', 'exit']);
  });

  it('is mode-aware: the name must be given inside the right VLAN', () => {
    const r = check('vlan 41\nname SALES\nvlan 42', vlanAnswer);
    expect(r.outcome).not.toBe('correct');
  });

  it('says what is missing when a line stops short or goes on too long (Joseph)', () => {
    const atExec = { hostname: 'R1', mode: 'priv-exec' as const };
    const filtered: CommandAnswer = {
      lines: ['show running-config | include hostname'],
      order: 'strict',
    };
    const short = check('show running-config', filtered, atExec);
    expect(short.outcome).toBe('incorrect');
    expect(short.errorClass).toBe('missing-filter');
    const plain: CommandAnswer = { lines: ['show running-config'], order: 'strict' };
    expect(check('show running-config | include hostname', plain, atExec).errorClass).toBe(
      'extra-part',
    );
  });

  it('reports a different value as wrong-value with a token diff', () => {
    const r = check('vlan 42\nname HR', vlanAnswer);
    expect(r.outcome).toBe('incorrect');
    expect(r.errorClass).toBe('wrong-value');
    expect(r.diff).toEqual([{ line: 1, tokenIndex: 1, expected: 'SALES', got: 'HR' }]);
  });

  it('gives partial credit for a missing line', () => {
    const r = check('vlan 42', vlanAnswer);
    expect(r.outcome).toBe('partial');
    expect(r.errorClass).toBe('missing-line');
  });

  it('rejects extra lines unless they are navigation', () => {
    const r = check('vlan 42\nname SALES\nvlan 43', vlanAnswer);
    expect(r.outcome).toBe('incorrect');
    expect(r.errorClass).toBe('extra-line');
  });

  it('returns the IOS message and caret for a syntax error', () => {
    const r = check('vlan 42\nnme SALES', vlanAnswer);
    expect(r.outcome).toBe('incorrect');
    expect(r.errorClass).toBe('syntax');
    expect(r.iosMessage).toEqual({
      line: 1,
      text: "% Invalid input detected at '^' marker.",
      caretColumn: 0,
    });
  });

  it('does not call a different command "part of the configuration" (design review #1)', () => {
    // Joseph's screenshot: "Create VLAN 783" from SW1>, answered with enable + show vlan.
    const start = { hostname: 'SW1', mode: 'user-exec' as const };
    const answer: CommandAnswer = {
      lines: ['vlan 783'],
      order: 'mode-aware',
      allowExtra: 'navigation',
    };
    const prefix = ['enable', 'configure terminal'];
    const run = (input: string) => grade({ input, start, answer, prefix }, opts);

    const other = run('enable\nshow vlan');
    expect(other.outcome).toBe('incorrect');
    expect(other.errorClass).toBe('wrong-command');
    expect(ERROR_FEEDBACK[other.errorClass!]).not.toMatch(/Part of the configuration/);

    const onlyPath = run('enable\nconfigure terminal');
    expect(onlyPath.outcome).toBe('incorrect');
    expect(onlyPath.errorClass).toBe('missing-command');

    expect(run('enable\nconfigure terminal\nvlan 783').outcome).toBe('correct');
  });

  it('a rejected line the learner then types right does not fail the answer (D-QA-09)', () => {
    // Joseph's screenshot: `em` instead of `en` from R1>, then the whole way in, typed right.
    const router = { grammar: defaultGrammar(), model: 'isr2911' as const };
    const start = { hostname: 'R1', mode: 'user-exec' as const };
    const answer: CommandAnswer = { lines: ['passive-interface g0/1'], order: 'strict' };
    const prefix = ['enable', 'configure terminal', 'router eigrp 100'];
    const run = (input: string) => grade({ input, start, answer, prefix }, router);

    const typo = run('em\nen\nconf t\nrouter eigrp 100\npassive-interface g0/1');
    expect(typo.outcome).toBe('correct');
    expect(typo.recovered).toBe('path');
    expect(typo.iosMessage?.line).toBe(0);

    const retry = run(
      'en\nconf t\nrouter eigrp 100\npasive-interface g0/1\npassive-interface g0/1',
    );
    expect(retry.outcome).toBe('correct');
    expect(retry.recovered).toBe('answer');

    const wrong = run('em\nen\nconf t\nrouter eigrp 100\npassive-interface g0/2');
    // The wrong interface is the mistake, not the typo before it.
    expect(wrong.outcome).toBe('incorrect');
    expect(wrong.errorClass).toBe('wrong-value');
    expect(wrong.iosMessage).toBeUndefined();

    // Typed in the wrong mode: the missing line's failed try shows its IOS message.
    const mode = run('em\nen\nconf t\npassive-interface g0/1');
    expect(mode.outcome).toBe('incorrect');
    expect(mode.iosMessage?.line).toBe(3);
    expect(run('en\nconf t\nrouter eigrp 100\npassive-interface g0/1').recovered).toBeUndefined();
  });

  it('treats name case as sensitive when asked, and passwords always', () => {
    const sensitive = { ...vlanAnswer, nameCase: 'sensitive' as const };
    expect(check('vlan 42\nname sales', sensitive).outcome).toBe('incorrect');
    const pw: CommandAnswer = { lines: ['vtp password Secret'], order: 'strict' };
    expect(check('vtp password secret', pw).outcome).toBe('incorrect');
    expect(check('vtp pass Secret', pw).outcome).toBe('correct');
  });

  it('accepts "do show" or leaving config mode for a show answer', () => {
    const answer: CommandAnswer = {
      lines: ['do show vlan brief'],
      order: 'any',
      allowExtra: 'navigation',
    };
    expect(check('do sh vlan br', answer).outcome).toBe('correct');
    expect(check('end\nsh vlan br', answer).outcome).toBe('correct');
  });

  it('flags a strict-order answer typed in another order', () => {
    const answer: CommandAnswer = {
      lines: ['switchport mode access', 'switchport access vlan 10'],
      order: 'strict',
    };
    const r = check('sw acc vlan 10\nsw mo acc', answer, atIf);
    expect(r.outcome).toBe('partial');
    expect(r.errorClass).toBe('wrong-order');
    expect(check('sw mo acc\nsw acc vlan 10', answer, atIf).outcome).toBe('correct');
  });

  it('tries alternatives', () => {
    const answer: CommandAnswer = {
      lines: ['copy running-config startup-config'],
      alternatives: [['write memory']],
      order: 'strict',
    };
    const atPriv = { hostname: 'SW1', mode: 'priv-exec' as const };
    expect(check('wr', answer, atPriv).outcome).toBe('correct');
    expect(check('copy run start', answer, atPriv).outcome).toBe('correct');
  });

  it('detects M-ALLOWED-OVERWRITE when "add" is missing', () => {
    const answer: CommandAnswer = {
      lines: ['switchport trunk allowed vlan add 30'],
      order: 'strict',
    };
    const r = check('switchport trunk allowed vlan 30', answer, atIf);
    expect(r.outcome).toBe('incorrect');
    expect(r.misconceptionIds).toContain('M-ALLOWED-OVERWRITE');
  });

  it('reports wrong-mode for a command typed in the wrong mode', () => {
    const answer: CommandAnswer = { lines: ['configure terminal', 'vlan 10'], order: 'strict' };
    const r = check('vlan 10', answer, { hostname: 'SW1', mode: 'priv-exec' });
    expect(r.errorClass).toBe('wrong-mode');
    expect(r.misconceptionIds).toContain('M-WRONG-MODE');
  });

  it('throws when the expected answer itself does not parse (content bug)', () => {
    expect(() => check('vlan 10', { lines: ['vlam 10'], order: 'strict' })).toThrow(
      /Expected answer does not parse/,
    );
  });

  it('keeps the assisted flag', () => {
    const r = grade(
      { input: 'vlan 42\nname SALES', start: atGlobal, answer: vlanAnswer, assisted: true },
      opts,
    );
    expect(r.assisted).toBe(true);
  });

  it('grades a typical answer in well under 5 ms (spec §8.11)', () => {
    check('vlan 42\nname SALES', vlanAnswer);
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) check('vlan 42\nname SALES', vlanAnswer);
    expect((performance.now() - t0) / 100).toBeLessThan(5);
  });
});
