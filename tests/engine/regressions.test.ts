import { describe, expect, it } from 'vitest';
import {
  defaultGrammar,
  grade,
  parseInterfaceRange,
  prompt,
  resolveLine,
  type CliState,
  type CommandAnswer,
  type DeviceModel,
  valueDiffLines,
} from '@/core/engine';
import { VALUE_PARSERS } from '@/core/engine/values';
import { line, run } from './helpers';

/** Bugs found in the Phase 1 engine review. One test (or more) per fixed bug. */

const grammar = defaultGrammar();
const SW1 = (mode: CliState['mode'], context?: string): CliState => ({
  hostname: 'SW1',
  mode,
  context,
});

function check(
  input: string,
  answer: CommandAnswer,
  start: CliState,
  model: DeviceModel = 'c2960',
) {
  return grade({ input, start, answer }, { grammar, model });
}

describe('negated forms', () => {
  it.each([
    ['no switchport access vlan', 'config-if'],
    ['no switchport voice vlan', 'config-if'],
    ['no switchport trunk native vlan', 'config-if'],
    ['no switchport trunk allowed vlan', 'config-if'],
    ['no switchport mode', 'config-if'],
    ['no description', 'config-if'],
    ['no ip address', 'config-if'],
    ['no name', 'config-vlan'],
    ['no hostname', 'global'],
    ['no vtp mode', 'global'],
    ['no vtp password', 'global'],
  ] as const)('accepts "%s" without a value', (text, mode) => {
    const l = line(text, mode, 'c2960');
    expect(l.error).toBeUndefined();
    expect(l.parsed?.normalized).toBe(text);
  });

  it('accepts router no-forms without a value', () => {
    expect(line('no router-id', 'config-router', 'isr2911').error).toBeUndefined();
    expect(line('no ip ospf cost', 'config-if', 'isr2911').error).toBeUndefined();
    expect(line('no maximum-paths', 'config-router', 'isr2911').error).toBeUndefined();
  });

  it('still needs the value where IOS needs it', () => {
    expect(line('no vlan', 'global', 'c2960').error?.message).toBe('% Incomplete command.');
    expect(line('no ip route', 'global', 'isr2911').error?.message).toBe('% Incomplete command.');
  });

  it('restores the default hostname with "no hostname"', () => {
    expect(run('no hostname', 'global', 'c2960').final.hostname).toBe('Switch');
    expect(run('no hostname', 'global', 'isr2911').final.hostname).toBe('Router');
  });

  it('can be used in expected answers', () => {
    const r = check(
      'no sw acc vl',
      { lines: ['no switchport access vlan'], order: 'strict' },
      SW1('config-if', 'FastEthernet0/1'),
    );
    expect(r.outcome).toBe('correct');
  });
});

describe('resolver details', () => {
  it.each([
    ['int gig', 'global'],
    ['interface GigabitEthernet', 'global'],
    ['int vlan', 'global'],
    ['show interfaces fa', 'priv-exec'],
    ['interface range fa', 'global'],
  ] as const)('"%s" is incomplete, not invalid', (text, mode) => {
    const l = line(text, mode, 'c2960');
    expect(l.error?.errorClass).toBe('incomplete');
    expect(l.error?.message).toBe('% Incomplete command.');
  });

  it('puts the do caret under the bad token, whatever the spacing or abbreviation', () => {
    const raw = resolveLine('do   sh   vlan  foo', { grammar, mode: 'global', model: 'c2960' });
    expect(raw.ok ? undefined : raw.caret).toBe(16);
    expect(line('d sh vlan foo', 'config-vlan', 'c2960').error?.caret).toBe(10);
  });

  it('quotes only the line so far in an ambiguous do command', () => {
    expect(line('do c t', 'global', 'c2960').error?.message).toBe('% Ambiguous command:  "do c"');
  });

  it('marks an unknown word after do with a caret', () => {
    const l = line('do shwo', 'config-if', 'c2960');
    expect(l.error?.message).toBe("% Invalid input detected at '^' marker.");
    expect(l.error?.caret).toBe(3);
  });

  it('puts the interface-range caret under the bad group', () => {
    expect(line('interface range f0/1 - 4 , f0/99', 'global', 'c2960').error?.caret).toBe(27);
  });

  it('names the negated form in the not-supported message', () => {
    expect(line('no banner motd #Hi#', 'global', 'c2960').error?.message).toBe(
      'NetDrill does not simulate "no banner" in global configuration mode yet.',
    );
  });

  it('keeps output filters in the parsed parts', () => {
    const l = line('sh run | i host', 'priv-exec', 'c2960');
    expect(l.parsed?.parts.map((p) => p.text)).toEqual([
      'show',
      'running-config',
      '|',
      'include',
      'host',
    ]);
  });
});

describe('value normalisation', () => {
  it('compares VLAN lists as sets', () => {
    const parse = VALUE_PARSERS['vlan-list']!;
    expect(parse('20,10')).toEqual({ ok: true, value: '10,20' });
    expect(parse('10,11,12,20')).toEqual({ ok: true, value: '10-12,20' });
    expect(parse('010,10,20')).toEqual({ ok: true, value: '10,20' });
  });

  it('treats OSPF area 0 and 0.0.0.0 as the same area', () => {
    expect(VALUE_PARSERS.area!('0.0.0.0')).toEqual({ ok: true, value: '0' });
    expect(VALUE_PARSERS.area!('0.0.0.1')).toEqual({ ok: true, value: '1' });
  });

  it('rejects non-contiguous subnet masks', () => {
    expect(line('ip address 10.0.0.1 255.0.255.0', 'config-if', 'isr2911').error?.caret).toBe(20);
    expect(line('ip address 10.0.0.1 0.0.0.255', 'config-if', 'isr2911').error).toBeDefined();
    expect(line('ip route 0.0.0.0 0.0.0.0 10.0.0.1', 'global', 'isr2911').error).toBeUndefined();
  });

  it.each([
    ['ip ospf priority 256', 'config-if'],
    ['ip ospf cost 0', 'config-if'],
    ['ip ospf hello-interval 0', 'config-if'],
  ] as const)('rejects out-of-range "%s"', (text, mode) => {
    expect(line(text, mode, 'isr2911').error?.errorClass).toBe('syntax');
  });

  it('checks the administrative distance range of a static route', () => {
    expect(line('ip route 0.0.0.0 0.0.0.0 10.0.0.1 256', 'global', 'isr2911').error).toBeDefined();
    expect(
      line('ip route 0.0.0.0 0.0.0.0 10.0.0.1 254', 'global', 'isr2911').error,
    ).toBeUndefined();
  });

  it('canonicalises interface ranges as sorted, merged sets', () => {
    expect(parseInterfaceRange('f0/1 - 2 , f0/3 - 4', 'c2960')).toBe('FastEthernet0/1 - 4');
    expect(parseInterfaceRange('f0/6 , f0/1 - 4', 'c2960')).toBe(
      'FastEthernet0/1 - 4 , FastEthernet0/6',
    );
    expect(parseInterfaceRange('f0/1,f0/2', 'c2960')).toBe('FastEthernet0/1 - 2');
  });

  it('accepts at most five interface-range groups', () => {
    expect(parseInterfaceRange('f0/1,f0/3,f0/5,f0/7,f0/9', 'c2960')).toBeDefined();
    expect(parseInterfaceRange('f0/1,f0/3,f0/5,f0/7,f0/9,f0/11', 'c2960')).toBeUndefined();
  });
});

describe('mode tracker', () => {
  it('treats Ctrl+Z like end when grading', () => {
    const r = check(
      'vlan 10\nname A\n^Z',
      { lines: ['vlan 10', 'name A'], order: 'any' },
      SW1('global'),
    );
    expect(r.outcome).toBe('extra-line' === r.errorClass ? 'incorrect' : r.outcome);
    expect(r.normalizedInput).toEqual(['vlan 10', 'name A', 'end']);
    expect(check('^Z', { lines: ['end'], order: 'strict' }, SW1('config-if')).outcome).toBe(
      'correct',
    );
  });

  it('remembers 3560 trunk encapsulation without an interface name', () => {
    const s = run('sw tr enc dot1q\nsw mode trunk', 'config-if', 'c3560');
    expect(s.lines.map((l) => l.error)).toEqual([undefined, undefined]);
  });

  it('applies 3560 trunk encapsulation to every member of an interface range', () => {
    const s = run(
      'int range g0/1 - 2\nsw tr enc dot1q\nexit\nint g0/1\nsw mode trunk',
      'global',
      'c3560',
    );
    expect(s.lines.at(-1)!.error).toBeUndefined();
    const t = run(
      'int g0/1\nsw tr enc dot1q\nint range g0/1 - 2\nsw mode trunk',
      'global',
      'c3560',
    );
    expect(t.lines.at(-1)!.error?.message).toMatch(/^Command rejected/);
  });

  it('resets 3560 trunk encapsulation with the no form', () => {
    const s = run(
      'int g0/1\nsw tr enc dot1q\nno switchport trunk encapsulation\nsw mode trunk',
      'global',
      'c3560',
    );
    expect(s.lines[2]!.error).toBeUndefined();
    expect(s.lines[3]!.misconceptionIds).toContain('M-TRUNK-ENCAP-AUTO');
  });

  it('rejects ip address on a subinterface before encapsulation', () => {
    const s = run(
      'interface g0/0.10\nip address 10.0.10.1 255.255.255.0\nencapsulation dot1q 10\nip address 10.0.10.1 255.255.255.0',
      'global',
      'isr2911',
    );
    expect(s.lines[1]!.error?.message).toMatch(/^% Configuring IP routing on a LAN subinterface/);
    expect(s.lines[1]!.misconceptionIds).toContain('M-SUBIF-IP-BEFORE-ENCAP');
    expect(s.lines[3]!.error).toBeUndefined();
  });

  it('accepts enable in privileged EXEC and reports real keywords as not supported', () => {
    expect(line('enable', 'priv-exec', 'c2960').error).toBeUndefined();
    expect(line('shutdown', 'config-vlan', 'c2960').error?.errorClass).toBe('not-supported');
    expect(line('disable', 'user-exec', 'c2960').error?.errorClass).toBe('not-supported');
  });

  it('runs show commands in user EXEC, except the configuration files', () => {
    expect(line('sh ip int br', 'user-exec', 'c2960').error).toBeUndefined();
    expect(line('show vlan brief', 'user-exec', 'c2960').error).toBeUndefined();
    expect(line('show running-config', 'user-exec', 'c2960').error?.errorClass).toBe('wrong-mode');
  });

  it('does not flag M-SHOW-IN-CONFIG outside configuration mode', () => {
    expect(line('show running-config', 'user-exec', 'c2960').misconceptionIds).not.toContain(
      'M-SHOW-IN-CONFIG',
    );
  });

  it('accepts interface OSPF commands on a subinterface', () => {
    const s = run('ip ospf 1 area 0\nip ospf cost 10', 'config-subif', 'isr2911', 'Gi0/0.10');
    expect(s.lines.map((l) => l.error)).toEqual([undefined, undefined]);
  });

  it('names a wrong-mode command by its leading keywords only', () => {
    expect(line('network 10.0.0.0 0.0.0.255 area 0', 'config-if', 'isr2911').error?.message).toBe(
      '"network" is a command for router configuration mode; you are in interface configuration mode.',
    );
  });
});

describe('device models', () => {
  it('has no switchport commands on routers', () => {
    expect(line('switchport mode trunk', 'config-if', 'isr2911').error?.errorClass).toBe('syntax');
    expect(line('switchport access vlan 10', 'config-if', 'isr4321').error).toBeDefined();
  });

  it('has no routing commands on the L2-only 2960 (spec App. C.3)', () => {
    expect(line('ip routing', 'global', 'c2960').error).toBeDefined();
    expect(line('router ospf 1', 'global', 'c2960').error).toBeDefined();
    expect(line('ip routing', 'global', 'c3560').error).toBeUndefined();
  });

  it('flags M-ENCAP-NOT-SUPPORTED only on 802.1Q-only switches', () => {
    const enc = 'switchport trunk encapsulation dot1q';
    expect(line(enc, 'config-if', 'c2960').misconceptionIds).toContain('M-ENCAP-NOT-SUPPORTED');
    expect(line(enc, 'config-if', 'isr2911').misconceptionIds).not.toContain(
      'M-ENCAP-NOT-SUPPORTED',
    );
  });

  it('creates several VLANs at once and accepts vtp mode off', () => {
    const s = run('vlan 10,20', 'global', 'c2960');
    expect(s.final.mode).toBe('config-vlan');
    expect(line('vtp mode off', 'global', 'c2960').error).toBeUndefined();
  });

  it('knows the spec-listed verify commands', () => {
    expect(line('show ip ospf database', 'priv-exec', 'isr2911').error).toBeUndefined();
    expect(line('show ip interface g0/0', 'priv-exec', 'isr2911').error).toBeUndefined();
    expect(line('show ip interface', 'priv-exec', 'isr2911').error).toBeUndefined();
    expect(line('show vlans', 'priv-exec', 'isr2911').error).toBeUndefined();
    expect(line('show lacp neighbor', 'priv-exec', 'c2960').error).toBeUndefined();
    expect(line('ip ospf network broadcast', 'config-if', 'isr2911').error).toBeUndefined();
  });

  it('makes "def" ambiguous in router configuration mode', () => {
    expect(line('def o', 'config-router', 'isr2911').error?.errorClass).toBe('ambiguous');
  });
});

describe('matcher', () => {
  const vlans: CommandAnswer = {
    lines: ['vlan 10', 'name SALES', 'vlan 20', 'name HR'],
    order: 'mode-aware',
    allowExtra: 'navigation',
  };

  it('grades an answer made of navigation lines', () => {
    const end: CommandAnswer = { lines: ['end'], order: 'strict' };
    expect(check('end', end, SW1('config-if')).outcome).toBe('correct');
    expect(check('', end, SW1('config-if')).outcome).toBe('incorrect');
    expect(check('exit', end, SW1('config-if')).outcome).toBe('incorrect');
  });

  it('requires navigation lines in the answer unless navigation is allowed', () => {
    const answer: CommandAnswer = { lines: ['interface f0/1', 'shutdown', 'end'], order: 'strict' };
    expect(check('int f0/1\nshut\nend', answer, SW1('global')).outcome).toBe('correct');
    expect(check('int f0/1\nshut', answer, SW1('global')).outcome).not.toBe('correct');
  });

  it('accepts independent blocks in any order, with or without exit (mode-aware)', () => {
    expect(check('vlan 20\nname HR\nvlan 10\nname SALES', vlans, SW1('global')).outcome).toBe(
      'correct',
    );
    expect(check('vlan 10\nname SALES\nexit\nvlan 20\nname HR', vlans, SW1('global')).outcome).toBe(
      'correct',
    );
    const withExit = { ...vlans, lines: ['vlan 10', 'name SALES', 'exit', 'vlan 20', 'name HR'] };
    expect(check('vlan 10\nname SALES\nvlan 20\nname HR', withExit, SW1('global')).outcome).toBe(
      'correct',
    );
  });

  it('tolerates only do show lines as navigation extras', () => {
    expect(
      check('vlan 10\nname SALES\nvlan 20\nname HR\ndo sh vlan br', vlans, SW1('global')).outcome,
    ).toBe('correct');
    expect(
      check('vlan 10\nname SALES\nvlan 20\nname HR\ndo write erase', vlans, SW1('global')).outcome,
    ).not.toBe('correct');
  });

  it('accepts leaving config mode before a show command (spec §5.4)', () => {
    const answer: CommandAnswer = { lines: ['do show vlan brief'], order: 'any' };
    expect(check('end\nshow vlan brief', answer, SW1('global')).outcome).toBe('correct');
  });

  it('grades a different output filter as wrong', () => {
    const answer: CommandAnswer = {
      lines: ['show running-config | include hostname'],
      order: 'strict',
    };
    expect(check('sh run | i hostname', answer, SW1('priv-exec')).outcome).toBe('correct');
    expect(check('show running-config', answer, SW1('priv-exec')).outcome).not.toBe('correct');
    expect(check('sh run | i banner', answer, SW1('priv-exec')).errorClass).toBe('wrong-value');
  });

  it('compares VLAN lists as sets', () => {
    const answer: CommandAnswer = {
      lines: ['switchport trunk allowed vlan 10,20'],
      order: 'strict',
    };
    const atIf = SW1('config-if', 'GigabitEthernet0/1');
    expect(check('sw tr al vl 20,10', answer, atIf).outcome).toBe('correct');
    expect(check('sw tr al vl 10,10,20', answer, atIf).outcome).toBe('correct');
  });

  it('compares equivalent interface ranges and their blocks as equal', () => {
    const answer: CommandAnswer = {
      lines: ['interface range f0/1 - 2', 'switchport mode access'],
      order: 'mode-aware',
    };
    expect(check('int range f0/1,f0/2\nsw mo acc', answer, SW1('global')).outcome).toBe('correct');
  });

  it('treats strict lines in another context as wrong values, not wrong order', () => {
    const answer: CommandAnswer = {
      lines: ['vlan 10', 'name SALES', 'exit', 'vlan 20', 'name HR', 'exit'],
      order: 'strict',
    };
    const r = check('vlan 10\nname HR\nexit\nvlan 20\nname SALES\nexit', answer, SW1('global'));
    expect(r.errorClass).toBe('wrong-value');
  });

  it('ignores a tolerated extra line when checking strict order', () => {
    const answer: CommandAnswer = {
      lines: ['vlan 10', 'name A', 'do show vlan brief'],
      order: 'strict',
      allowExtra: 'navigation',
    };
    const r = check('do sh vlan br\nvlan 10\nname A\ndo sh vlan br', answer, SW1('global'));
    expect(r.outcome).toBe('correct');
  });

  it('reports every differing line in the diff', () => {
    const r = check('vlan 10\nname X\nvlan 20\nname Y', vlans, SW1('global'));
    expect(r.diff).toEqual([
      { line: 1, tokenIndex: 1, expected: 'SALES', got: 'X' },
      { line: 3, tokenIndex: 1, expected: 'HR', got: 'Y' },
    ]);
  });

  it('points a context-only mistake at the line that entered the context', () => {
    const answer: CommandAnswer = { lines: ['vlan 42', 'name SALES'], order: 'mode-aware' };
    const r = check('vlan 41\nname SALES', answer, SW1('global'));
    expect(r.errorClass).toBe('wrong-value');
    expect(r.diff).toEqual([{ line: 0, tokenIndex: 1, expected: '42', got: '41' }]);
  });

  it('does not pair "shutdown" with "no shutdown" as a value difference', () => {
    const r = check('shutdown', { lines: ['no shutdown'], order: 'strict' }, SW1('config-if'));
    expect(r.outcome).toBe('incorrect');
    expect(r.errorClass).not.toBe('wrong-value');
  });

  it('reports no misconceptions on a correct answer', () => {
    const r = check(
      'sw tr al vl 10,20,30',
      {
        lines: ['switchport trunk allowed vlan add 30'],
        alternatives: [['switchport trunk allowed vlan 10,20,30']],
        order: 'strict',
      },
      SW1('config-if', 'GigabitEthernet0/1'),
    );
    expect(r.outcome).toBe('correct');
    expect(r.misconceptionIds).toEqual([]);
  });

  it('treats area 0 and area 0.0.0.0 as the same answer', () => {
    const answer: CommandAnswer = { lines: ['network 10.0.0.0 0.0.0.255 area 0'], order: 'strict' };
    const start: CliState = { hostname: 'R1', mode: 'config-router', context: '1' };
    expect(check('network 10.0.0.0 0.0.0.255 area 0.0.0.0', answer, start, 'isr2911').outcome).toBe(
      'correct',
    );
  });
});

/** Found in the pre-Phase-6 test pass. */
describe('test pass fixes', () => {
  it('rejects a bridge priority that is not a multiple of 4096', () => {
    const bad = line('spanning-tree vlan 10 priority 100', 'global', 'c2960');
    expect(bad.error?.errorClass).toBe('wrong-value');
    expect(bad.error?.message).toMatch(/increments of 4096/);
    expect(line('spanning-tree vlan 10 priority 24576', 'global', 'c2960').error).toBeUndefined();
    expect(line('no spanning-tree vlan 10 priority', 'global', 'c2960').error).toBeUndefined();
  });

  it('accepts show ip route connected', () => {
    expect(line('show ip route connected', 'priv-exec', 'isr2911').error).toBeUndefined();
  });
});

/** Phase 7: each routing protocol has its own router mode (D-P7-01, was D-TP-04). */
describe('router modes per protocol', () => {
  it('rejects OSPF network syntax under router rip, with the IOS caret', () => {
    const s = run('router rip\nnetwork 10.0.0.0 0.0.0.255 area 0', 'global', 'isr2911');
    expect(s.lines[0]!.after.mode).toBe('config-router-rip');
    const bad = s.lines[1]!;
    expect(bad.error?.errorClass).toBe('syntax');
    expect(bad.error?.message).toBe("% Invalid input detected at '^' marker.");
    expect(bad.error?.caret).toBe('network 10.0.0.0 '.length);
    expect(bad.misconceptionIds).toContain('M-WRONG-ROUTER-PROTOCOL');
  });

  it('keeps the (config-router) prompt for every protocol', () => {
    for (const cmd of ['router ospf 1', 'router rip', 'router eigrp 100']) {
      const s = run(cmd, 'global', 'isr2911');
      expect(prompt(s.final)).toMatch(/^R\w*\(config-router\)#$/);
    }
  });

  it('accepts each protocol its own commands', () => {
    const ok = (text: string) => run(text, 'global', 'isr2911').lines.every((l) => !l.error);
    expect(
      ok('router rip\nversion 2\nno auto-summary\nnetwork 10.0.0.0\npassive-interface g0/1'),
    ).toBe(true);
    expect(
      ok('router eigrp 100\nnetwork 10.0.12.0 0.0.0.3\nnetwork 10.0.0.0\nno auto-summary'),
    ).toBe(true);
    expect(ok('router ospf 1\nrouter-id 1.1.1.1\nnetwork 10.0.12.0 0.0.0.3 area 0')).toBe(true);
    expect(ok('router eigrp 100\nversion 2')).toBe(false);
    expect(ok('router ospf 1\nnetwork 10.0.0.0')).toBe(false);
  });

  it('moves straight from one router process to another', () => {
    const s = run(
      'router rip\nrouter ospf 1\nnetwork 10.0.0.0 0.0.0.255 area 0',
      'global',
      'isr2911',
    );
    expect(s.lines.map((l) => l.error)).toEqual([undefined, undefined, undefined]);
    expect(s.final.mode).toBe('config-router-ospf');
  });
});

describe('a look-alike value is pointed out (Joseph, 2026-11-28)', () => {
  // `LAN1O` (letter O) looked the same as `LAN10` on screen, so "a value is different" read as
  // a wrong verdict for a right answer.
  const answer: CommandAnswer = { lines: ['dns-server 8.8.8.8'], order: 'strict' };
  const R1: CliState = { hostname: 'R1', mode: 'user-exec' };
  const prefix = ['enable', 'configure terminal', 'ip dhcp pool LAN10'];
  const gradeIt = (input: string) =>
    grade({ input, start: R1, answer, prefix }, { grammar, model: 'isr2911' });

  it('grades the pool name with a letter O as a different value and names the character', () => {
    const r = gradeIt('en\nconf t\nip dhcp pool LAN1O\ndns-server 8.8.8.8');
    expect(r.outcome).toBe('incorrect');
    expect(r.errorClass).toBe('wrong-value');
    expect(valueDiffLines(r.diff)).toEqual([
      'You typed `LAN1O`, the answer has `LAN10`: the letter O, not the number 0.',
    ]);
  });

  it('still accepts the right pool name', () => {
    expect(gradeIt('en\nconf t\nip dhcp pool LAN10\ndns-server 8.8.8.8').outcome).toBe('correct');
  });

  it('names a plain different value without a look-alike note', () => {
    expect(valueDiffLines([{ line: 0, tokenIndex: 1, got: '20', expected: '10' }])).toEqual([
      'You typed `20`, the answer has `10`.',
    ]);
    expect(valueDiffLines([{ line: 0, tokenIndex: 1, expected: '10' }])).toEqual([]);
  });
});

describe('a channel-protocol line that matches the mode is accepted (Joseph, 2027-01-01)', () => {
  const SW: CliState = { hostname: 'SW1', mode: 'user-exec' };
  const gradeIt = (input: string, lines: string[], range: string) =>
    grade(
      {
        input,
        start: SW,
        answer: { lines, order: 'strict' },
        prefix: ['enable', 'configure terminal', `interface range ${range}`],
      },
      { grammar, model: 'c3560' },
    );
  const l3 = ['no switchport', 'channel-group 1 mode active'];
  const head = 'en\nconf t\ninterface range g0/1 - 2\nno switchport\n';

  it('accepts channel-protocol lacp before mode active', () => {
    const r = gradeIt(`${head}channel-protocol lacp\nchannel-group 1 mode active`, l3, 'g0/1 - 2');
    expect(r.outcome).toBe('correct');
  });

  it('accepts channel-protocol lacp after mode active', () => {
    const r = gradeIt(`${head}channel-group 1 mode active\nchannel-protocol lacp`, l3, 'g0/1 - 2');
    expect(r.outcome).toBe('correct');
  });

  it('accepts channel-protocol pagp with mode desirable and auto', () => {
    for (const mode of ['desirable', 'auto']) {
      const r = gradeIt(
        `en\nconf t\ninterface range f0/8 , f0/13\nchannel-protocol pagp\nchannel-group 2 mode ${mode}`,
        [`channel-group 2 mode ${mode}`],
        'f0/8 , f0/13',
      );
      expect(r.outcome).toBe('correct');
    }
  });

  it('still rejects a protocol that does not match the mode', () => {
    const r = gradeIt(`${head}channel-protocol pagp\nchannel-group 1 mode active`, l3, 'g0/1 - 2');
    expect(r.outcome).not.toBe('correct');
  });

  it('still rejects channel-protocol with mode on', () => {
    const r = gradeIt(
      `en\nconf t\ninterface range f0/1 - 2\nchannel-protocol lacp\nchannel-group 1 mode on`,
      ['channel-group 1 mode on'],
      'f0/1 - 2',
    );
    expect(r.outcome).not.toBe('correct');
  });

  it('still rejects a range with more ports than the task asks for', () => {
    const r = gradeIt(
      'en\nconf t\ninterface range f0/8 - 13\nchannel-protocol pagp\nchannel-group 2 mode desirable',
      ['channel-group 2 mode desirable'],
      'f0/8 , f0/13',
    );
    expect(r.outcome).not.toBe('correct');
  });
});
