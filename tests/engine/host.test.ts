import { describe, expect, it } from 'vitest';
import { gradeHost, type CommandAnswer } from '@/core/engine';

const one = (line: string, extra: Partial<CommandAnswer> = {}): CommandAnswer => ({
  lines: [line],
  order: 'strict',
  ...extra,
});

describe('gradeHost', () => {
  it('ignores case and extra spaces on Windows', () => {
    const r = gradeHost({
      input: '  IPCONFIG   /ALL ',
      shell: 'host-windows',
      answer: one('ipconfig /all'),
    });
    expect(r.outcome).toBe('correct');
  });

  it('is case-sensitive on Linux and macOS', () => {
    expect(
      gradeHost({ input: 'ip Route', shell: 'host-linux', answer: one('ip route') }).outcome,
    ).toBe('incorrect');
    expect(
      gradeHost({ input: 'NETSTAT -rn', shell: 'host-macos', answer: one('netstat -rn') }).outcome,
    ).toBe('incorrect');
  });

  it('does not accept abbreviations', () => {
    const r = gradeHost({
      input: 'ipconf /all',
      shell: 'host-windows',
      answer: one('ipconfig /all'),
    });
    expect(r.outcome).toBe('incorrect');
    expect(r.errorClass).toBeUndefined();
  });

  it('accepts an alternative', () => {
    const r = gradeHost({
      input: 'ip a',
      shell: 'host-linux',
      answer: one('ip address', { alternatives: [['ip a'], ['ip addr']] }),
    });
    expect(r.outcome).toBe('correct');
  });

  it('names the wrong or missing part', () => {
    const wrong = gradeHost({
      input: 'ipconfig /renew',
      shell: 'host-windows',
      answer: one('ipconfig /release'),
    });
    expect(wrong.errorClass).toBe('wrong-value');
    expect(wrong.diff).toEqual([{ line: 0, tokenIndex: 1, expected: '/release', got: '/renew' }]);
    const missing = gradeHost({
      input: 'ipconfig',
      shell: 'host-windows',
      answer: one('ipconfig /all'),
    });
    expect(missing.errorClass).toBe('missing-part');
    const extra = gradeHost({
      input: 'ping -t 10.0.0.1',
      shell: 'host-windows',
      answer: one('ping 10.0.0.1'),
    });
    expect(extra.outcome).toBe('incorrect');
  });

  it('grades several lines in order, or in any order', () => {
    const answer: CommandAnswer = {
      lines: ['ipconfig /release', 'ipconfig /renew'],
      order: 'strict',
    };
    const swapped = 'ipconfig /renew\nipconfig /release';
    expect(gradeHost({ input: swapped, shell: 'host-windows', answer }).errorClass).toBe(
      'wrong-order',
    );
    expect(
      gradeHost({ input: swapped, shell: 'host-windows', answer: { ...answer, order: 'any' } })
        .outcome,
    ).toBe('correct');
    expect(
      gradeHost({ input: 'ipconfig /release', shell: 'host-windows', answer }).errorClass,
    ).toBe('missing-line');
  });
});
