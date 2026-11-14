import { describe, expect, it } from 'vitest';
import {
  broadcastOf,
  intToIp,
  ipToInt,
  isRight,
  LEVEL_PREFIXES,
  looksComplete,
  makeRound,
  networkOf,
  prefixForHosts,
  prefixToMask,
  usableHosts,
  wildcardOf,
  type SubnetLevel,
} from '@/core/drills/subnet';

const ip = (s: string) => ipToInt(s)!;

describe('IPv4 maths (worked examples from the CCNA books)', () => {
  it('network and broadcast', () => {
    expect(intToIp(networkOf(ip('172.16.45.200'), 20))).toBe('172.16.32.0');
    expect(intToIp(broadcastOf(ip('172.16.45.200'), 20))).toBe('172.16.47.255');
    expect(intToIp(networkOf(ip('192.168.1.77'), 26))).toBe('192.168.1.64');
    expect(intToIp(broadcastOf(ip('192.168.1.77'), 26))).toBe('192.168.1.127');
    expect(intToIp(networkOf(ip('10.200.3.4'), 13))).toBe('10.200.0.0');
    expect(intToIp(broadcastOf(ip('10.200.3.4'), 13))).toBe('10.207.255.255');
  });

  it('masks, wildcards and host counts', () => {
    expect(prefixToMask(26)).toBe('255.255.255.192');
    expect(prefixToMask(20)).toBe('255.255.240.0');
    expect(prefixToMask(9)).toBe('255.128.0.0');
    expect(prefixToMask(24)).toBe('255.255.255.0');
    expect(wildcardOf(21)).toBe('0.0.7.255');
    expect(wildcardOf(30)).toBe('0.0.0.3');
    expect(usableHosts(27)).toBe(30);
    expect(usableHosts(30)).toBe(2);
    expect(usableHosts(23)).toBe(510);
  });

  it('smallest subnet for a host count', () => {
    expect(prefixForHosts(50)).toBe(26);
    expect(prefixForHosts(62)).toBe(26);
    expect(prefixForHosts(63)).toBe(25);
    expect(prefixForHosts(2)).toBe(30);
    expect(prefixForHosts(500)).toBe(23);
  });
});

describe('generated rounds', () => {
  const levels: SubnetLevel[] = ['easy', 'medium', 'hard'];

  it('every answer is right by an independent check, and accepted when typed', () => {
    for (const level of levels) {
      for (let seed = 1; seed <= 60; seed++) {
        for (const q of makeRound(level, 10, seed)) {
          expect(isRight(q, q.answer)).toBe(true);
          expect(looksComplete(q, q.answer)).toBe(true);
          expect(q.steps.length).toBeGreaterThan(0);
          // The prefix in the prompt is inside the level's range.
          const m = /\/(\d+)/.exec(q.prompt);
          if (m) {
            const p = Number(m[1]);
            const [lo, hi] = LEVEL_PREFIXES[level];
            expect(p).toBeGreaterThanOrEqual(lo);
            expect(p).toBeLessThanOrEqual(hi);
          }
          // Recompute the address answers from the prompt.
          const addr = /`(\d+\.\d+\.\d+\.\d+)\/(\d+)`/.exec(q.prompt);
          if (addr) {
            const [, a, p] = addr;
            const n = networkOf(ip(a!), Number(p));
            const b = broadcastOf(ip(a!), Number(p));
            const want = {
              network: n,
              broadcast: b,
              'first-host': n + 1,
              'last-host': b - 1,
            }[q.kind as 'network'];
            if (want !== undefined) expect(q.answer).toBe(intToIp(want));
          }
          if (q.kind === 'same-subnet') {
            const [a, b2] = [...q.prompt.matchAll(/`(\d+\.\d+\.\d+\.\d+)`/g)].map((x) => x[1]!);
            const p = Number(/\/(\d+)/.exec(q.prompt)![1]);
            const same = networkOf(ip(a!), p) === networkOf(ip(b2!), p);
            expect(q.answer).toBe(same ? 'yes' : 'no');
          }
          if (q.kind === 'fit-hosts') {
            const hosts = Number(/needs ([\d,]+) hosts/.exec(q.prompt)![1]!.replace(/,/g, ''));
            expect(usableHosts(Number(q.answer))).toBeGreaterThanOrEqual(hosts);
            if (Number(q.answer) < 30)
              expect(usableHosts(Number(q.answer) + 1)).toBeLessThan(hosts);
          }
        }
      }
    }
  });

  it('a round practises every kind of question', () => {
    const kinds = new Set(makeRound('easy', 10, 5).map((q) => q.kind));
    expect(kinds.size).toBe(10);
  });

  it('accepts a prefix with or without the slash and ignores spaces', () => {
    const q = makeRound('easy', 10, 3).find((x) => x.kind === 'prefix')!;
    expect(isRight(q, `/${q.answer}`)).toBe(true);
    expect(isRight(q, ` ${q.answer} `)).toBe(true);
    const n = makeRound('easy', 10, 3).find((x) => x.kind === 'network')!;
    expect(isRight(n, ` ${n.answer} `)).toBe(true);
    expect(isRight(n, '1.2.3')).toBe(false);
  });

  it('prints readable steps', () => {
    const q = makeRound('medium', 10, 9).find((x) => x.kind === 'network')!;
    expect(q.steps.join(' ')).toMatch(/block size 256 − \d+ = \d+/);
  });
});
