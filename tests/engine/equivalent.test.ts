import { describe, expect, it } from 'vitest';
import { defaultGrammar, grade, type CliState, type CommandAnswer } from '@/core/engine';
import { VALUE_PARSERS } from '@/core/engine/values';
import { practiceContent } from '@/data/practice';

/** Spellings IOS stores as the same line are the same answer (D-QA-19). */
const grammar = defaultGrammar();
const R1 = (mode: CliState['mode'], context?: string): CliState => ({
  hostname: 'R1',
  mode,
  context,
});

function outcome(expected: string, input: string, start = R1('global')) {
  const answer: CommandAnswer = { lines: [expected], order: 'strict' };
  return grade({ input, start, answer }, { grammar, model: 'isr2911' }).outcome;
}

describe('equivalent spellings (D-QA-19)', () => {
  it.each([
    ['logging trap warnings', 'logging trap 4'],
    ['logging trap 4', 'logging trap warnings'],
    ['logging console errors', 'logging console 3'],
    ['logging monitor debugging', 'logging monitor 7'],
    ['ip domain-name lab.local', 'ip domain name lab.local'],
    ['no ip domain-lookup', 'no ip domain lookup'],
    ['ipv6 route 2001:db8:1::/64 2001:db8:12::2', 'ipv6 route 2001:0DB8:1:0::/64 2001:db8:12:0::2'],
  ])('%s = %s', (expected, input) => {
    expect(outcome(expected, input)).toBe('correct');
  });

  it.each([
    ['logging trap warnings', 'logging trap 3'],
    ['logging trap warnings', 'logging console 4'],
    ['ip domain-name lab.local', 'ip domain name other.local'],
    ['no ip domain-lookup', 'ip domain lookup'],
    ['ipv6 route 2001:db8:1::/64 2001:db8:12::2', 'ipv6 route 2001:db8:10::/64 2001:db8:12::2'],
  ])('%s is not %s', (expected, input) => {
    expect(outcome(expected, input)).not.toBe('correct');
  });

  it('writes one IPv6 address one way and refuses what is not an address', () => {
    const parse = VALUE_PARSERS.ipv6!;
    for (const [text, value] of [
      ['2001:0DB8:0:0:0:0:0:1', '2001:db8::1'],
      ['FE80::2', 'fe80::2'],
      ['::', '::'],
      ['0:0:0:0:0:0:0:0', '::'],
      ['2001:db8:0:1:0:0:0:1', '2001:db8:0:1::1'],
      ['1:0:2:3:4:5:6:7', '1:0:2:3:4:5:6:7'],
      ['1:2:3:4:5:6:7::', '1:2:3:4:5:6:7:0'],
    ]) {
      expect(parse(text!), text).toEqual({ ok: true, value });
    }
    for (const text of [
      '1:2:3',
      '12345::1',
      '1::2::3',
      '1:2:3:4:5:6:7:8:9',
      ':1:2:3:4:5:6:7',
      ':',
    ]) {
      expect(parse(text).ok, text).toBe(false);
    }
  });
});

describe('the same config typed in another way (D-QA-19)', () => {
  const vty = (range: string) => `line vty ${range}\nlogin local\ntransport input ssh`;
  it.each([
    ['rip.router-rip.type.001', {}, 'router rip\nversion 2\nend'],
    ['device-hardening.line-vty.type.001', {}, `${vty('0 4')}\n${vty('5 15')}`],
    [
      'ssh.key-requirements.type.001',
      { user: 'admin', pw: 'S3cret' },
      `username admin secret S3cret\n${vty('0 4')}\n${vty('5 15')}`,
    ],
    [
      'etherchannel.channel-group-pagp.type.001',
      { a: '3', b: '5', grp: '2' },
      'int f0/3\nchannel-group 2 mode desirable\nint f0/5\nchannel-group 2 mode desirable',
    ],
  ])('%s', (id, params, input) => {
    const q = practiceContent().questions.get(id)!;
    if (q.type !== 'type-command') throw new Error('not a typed question');
    const fill = (s: string) =>
      Object.entries(params).reduce((t, [k, v]) => t.replaceAll(`{${k}}`, v), s);
    const answer: CommandAnswer = JSON.parse(fill(JSON.stringify(q.answer)));
    const { device, model = 'c2960' } = q.context!;
    const start: CliState = { hostname: device, mode: 'global' };
    const check = (text: string) =>
      grade({ input: text, start, answer }, { grammar, model }).outcome;
    expect(check(input)).toBe('correct');
    // The first half alone is not the whole answer.
    const lines = input.split('\n');
    expect(check(lines.slice(0, Math.floor(lines.length / 2)).join('\n'))).not.toBe('correct');
  });
});
