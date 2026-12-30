import { describe, expect, it } from 'vitest';
import { defaultGrammar, grade, type CommandAnswer, type GradeInput } from '@/core/engine';

/** Equivalent ACL forms are graded as the same answer (D-QA-16). */
const opts = { grammar: defaultGrammar(), model: 'isr4321' as const };
const atGlobal: GradeInput['start'] = { hostname: 'R1', mode: 'global' };
const atStd = { hostname: 'R1', mode: 'config-std-nacl' as const, context: 'BRANCH' };
const atExt = { hostname: 'R1', mode: 'config-ext-nacl' as const, context: 'WEB' };

function check(expected: string, input: string, start = atGlobal) {
  const answer: CommandAnswer = {
    lines: [expected],
    order: 'mode-aware',
    allowExtra: 'navigation',
  };
  return grade({ input, start, answer }, opts);
}
const same = (expected: string, input: string, start = atGlobal) =>
  expect(check(expected, input, start).outcome, input).toBe('correct');
const differs = (expected: string, input: string, start = atGlobal) =>
  expect(check(expected, input, start).outcome, input).not.toBe('correct');

describe('ACL equivalent answers (D-QA-16)', () => {
  it("accepts Joseph's case: 0.0.0.0 wildcard and port number vs host and www", () => {
    same(
      'access-list 135 permit tcp 192.168.147.0 0.0.0.255 host 10.0.0.80 eq www',
      'access-list 135 permit tcp 192.168.147.0 0.0.0.255 10.0.0.80 0.0.0.0 eq 80',
    );
    same(
      'access-list 135 permit tcp 192.168.147.0 0.0.0.255 10.0.0.80 0.0.0.0 eq 80',
      'access-list 135 permit tcp 192.168.147.0 0.0.0.255 host 10.0.0.80 eq www',
    );
  });

  it('rule 1: host X = X 0.0.0.0 (standard, extended, source and destination)', () => {
    same('access-list 10 permit host 10.1.1.1', 'access-list 10 permit 10.1.1.1 0.0.0.0');
    same('access-list 10 deny 10.1.1.1 0.0.0.0', 'access-list 10 deny host 10.1.1.1');
    same(
      'access-list 110 deny ip host 10.1.1.1 host 10.2.2.2',
      'access-list 110 deny ip 10.1.1.1 0.0.0.0 10.2.2.2 0.0.0.0',
    );
  });

  it('rule 2: any = 0.0.0.0 255.255.255.255', () => {
    same('access-list 10 permit any', 'access-list 10 permit 0.0.0.0 255.255.255.255');
    same(
      'access-list 110 permit ip any any',
      'access-list 110 permit ip 0.0.0.0 255.255.255.255 any',
    );
    same(
      'access-list 110 permit ip 0.0.0.0 255.255.255.255 0.0.0.0 255.255.255.255',
      'access-list 110 permit ip any any',
    );
  });

  it('rule 3: port names = numbers, for TCP and UDP', () => {
    const tcp: [string, number][] = [
      ['www', 80],
      ['domain', 53],
      ['telnet', 23],
      ['smtp', 25],
      ['ftp', 21],
      ['ftp-data', 20],
      ['pop3', 110],
    ];
    for (const [name, port] of tcp) {
      same(
        `access-list 110 permit tcp any any eq ${name}`,
        `access-list 110 permit tcp any any eq ${port}`,
      );
      same(
        `access-list 110 permit tcp any any eq ${port}`,
        `access-list 110 permit tcp any any eq ${name}`,
      );
    }
    const udp: [string, number][] = [
      ['domain', 53],
      ['tftp', 69],
      ['snmp', 161],
      ['bootps', 67],
      ['bootpc', 68],
      ['ntp', 123],
    ];
    for (const [name, port] of udp) {
      same(
        `access-list 110 permit udp any any eq ${name}`,
        `access-list 110 permit udp any any eq ${port}`,
      );
      same(
        `access-list 110 permit udp any any eq ${port}`,
        `access-list 110 permit udp any any eq ${name}`,
      );
    }
  });

  it('rule 3: a port name of the other protocol is not accepted (IOS rejects it)', () => {
    differs(
      'access-list 110 permit udp any any eq 69',
      'access-list 110 permit tcp any any eq tftp',
    );
    differs(
      'access-list 110 permit tcp any any eq 80',
      'access-list 110 permit udp any any eq www',
    );
  });

  it('rule 3: a different port is still wrong', () => {
    const r = check(
      'access-list 110 permit tcp any any eq www',
      'access-list 110 permit tcp any any eq 443',
    );
    expect(r.outcome).toBe('incorrect');
    expect(r.errorClass).toBe('wrong-value');
  });

  it('rule 4: in a standard ACL a bare X = host X', () => {
    same('access-list 10 permit host 10.1.1.1', 'access-list 10 permit 10.1.1.1');
    same('access-list 10 permit 10.1.1.1', 'access-list 10 permit 10.1.1.1 0.0.0.0');
    same('access-list 1300 deny host 10.1.1.1', 'access-list 1300 deny 10.1.1.1');
  });

  it('rule 4: in an extended ACL a bare address stays an error', () => {
    const r = check(
      'access-list 110 permit ip host 10.1.1.1 any',
      'access-list 110 permit ip 10.1.1.1 any',
    );
    expect(r.outcome).toBe('incorrect');
    expect(r.errorClass).toBe('syntax');
    differs('permit ip host 10.1.1.1 any', 'permit ip 10.1.1.1 any', atExt);
  });

  it('works in named ACLs too', () => {
    same('permit host 10.1.1.1', 'permit 10.1.1.1', atStd);
    same('deny any', 'deny 0.0.0.0 255.255.255.255', atStd);
    same(
      'permit tcp 192.168.147.0 0.0.0.255 host 10.0.0.80 eq www',
      'permit tcp 192.168.147.0 0.0.0.255 10.0.0.80 0.0.0.0 eq 80',
      atExt,
    );
    same(
      '10 permit udp any host 10.0.0.53 eq domain',
      '10 permit udp any 10.0.0.53 0.0.0.0 eq 53',
      atExt,
    );
  });

  it('source and destination order still matters', () => {
    differs(
      'access-list 110 permit tcp host 10.1.1.1 host 10.2.2.2 eq www',
      'access-list 110 permit tcp host 10.2.2.2 host 10.1.1.1 eq www',
    );
    differs(
      'access-list 110 permit tcp 192.168.147.0 0.0.0.255 host 10.0.0.80 eq 80',
      'access-list 110 permit tcp 10.0.0.80 0.0.0.0 192.168.147.0 0.0.0.255 eq 80',
    );
    differs(
      'access-list 110 permit ip host 10.1.1.1 any',
      'access-list 110 permit ip any host 10.1.1.1',
    );
  });

  it('a real wildcard is not turned into host or any', () => {
    differs('access-list 10 permit host 10.1.1.0', 'access-list 10 permit 10.1.1.0 0.0.0.255');
    differs('access-list 10 permit any', 'access-list 10 permit 10.1.1.0 255.255.255.255');
    differs('access-list 10 permit any', 'access-list 10 permit 0.0.0.0 0.0.0.255');
  });

  it('permit and deny still differ', () => {
    differs('access-list 10 permit host 10.1.1.1', 'access-list 10 deny 10.1.1.1');
  });

  it('`eq ftp` still means FTP, not ftp-data', () => {
    same('access-list 110 permit tcp any any eq 21', 'access-list 110 permit tcp any any eq ftp');
    differs(
      'access-list 110 permit tcp any any eq 20',
      'access-list 110 permit tcp any any eq ftp',
    );
  });
});
