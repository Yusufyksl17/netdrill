// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { applyFilter, checkOutputs, runShow } from '@/core/diagnose/investigate';
import { checkTopology, describeTopology, shortInterface } from '@/core/diagnose/topology';
import type { Topology } from '@/core/content';
import { defaultGrammar } from '@/core/engine';

const grammar = defaultGrammar();

const R1 = {
  model: 'isr2911' as const,
  outputs: [
    {
      command: 'show ip protocols',
      lines: [
        'Routing Protocol is "ospf 1"',
        '  Router ID 1.1.1.1',
        '  Distance: (default is 110)',
      ],
    },
    {
      command: 'show ip interface brief',
      lines: [
        'Interface              IP-Address      OK? Method Status                Protocol',
        'GigabitEthernet0/0     10.0.12.1       YES manual up                    up',
        'GigabitEthernet0/1     unassigned      YES unset  administratively down down',
      ],
    },
    {
      command: 'show running-config',
      lines: [
        'hostname R1',
        '!',
        'interface GigabitEthernet0/0',
        ' ip address 10.0.12.1 255.255.255.252',
        '!',
        'router ospf 1',
        ' network 10.0.12.0 0.0.0.3 area 0',
        '!',
      ],
    },
  ],
};

describe('runShow', () => {
  it('finds a stored output from an abbreviated command', () => {
    const r = runShow('sh ip int br', R1, { grammar });
    expect(r.kind).toBe('output');
    if (r.kind === 'output') {
      expect(r.command).toBe('show ip interface brief');
      expect(r.lines).toHaveLength(3);
    }
  });

  it('applies | include and | section', () => {
    const inc = runShow('show ip interface brief | include up', R1, { grammar });
    expect(inc.kind === 'output' && inc.lines).toEqual([
      'GigabitEthernet0/0     10.0.12.1       YES manual up                    up',
    ]);
    const sec = runShow('sh run | section router', R1, { grammar });
    expect(sec.kind === 'output' && sec.lines).toEqual([
      'router ospf 1',
      ' network 10.0.12.0 0.0.0.3 area 0',
    ]);
  });

  it('says which commands exist when a valid one has no output', () => {
    const r = runShow('show ip ospf neighbor', R1, { grammar });
    expect(r.kind).toBe('no-output');
    if (r.kind === 'no-output') expect(r.available).toContain('show ip protocols');
  });

  it('gives an IOS error with a caret for invalid input', () => {
    const r = runShow('show ip protocolz', R1, { grammar });
    expect(r.kind).toBe('error');
    if (r.kind === 'error') {
      expect(r.message).toContain('Invalid input');
      expect(r.caret).toBe(8);
    }
  });

  it('keeps the scenario read-only', () => {
    expect(runShow('conf t', R1, { grammar }).kind).toBe('read-only');
  });
});

describe('applyFilter', () => {
  const lines = ['a1', 'b2', 'a3'];
  it('include, exclude, begin', () => {
    expect(applyFilter(lines, 'include', 'a')).toEqual(['a1', 'a3']);
    expect(applyFilter(lines, 'exclude', 'a')).toEqual(['b2']);
    expect(applyFilter(lines, 'begin', 'b')).toEqual(['b2', 'a3']);
    expect(applyFilter(lines, 'begin', 'z')).toEqual([]);
  });
  it('treats a broken regex as plain text', () => {
    expect(applyFilter(['x(1', 'y'], 'include', 'x(')).toEqual(['x(1']);
  });
});

describe('checkOutputs', () => {
  it('accepts plain show commands and rejects others and duplicates', () => {
    expect(checkOutputs(R1, { grammar })).toEqual([]);
    const bad = checkOutputs(
      {
        model: 'isr2911',
        outputs: [
          { command: 'configure terminal', lines: [] },
          { command: 'show ip int brief', lines: [] },
          { command: 'show ip interface brief', lines: [] },
          { command: 'show vlan brief', lines: [] },
        ],
      },
      { grammar },
    );
    expect(bad).toHaveLength(3);
  });
});

describe('topology helpers', () => {
  const topo: Topology = {
    id: 'topo.test',
    devices: [
      { id: 'R1', type: 'router', model: 'isr2911', x: 10, y: 10 },
      { id: 'SW1', type: 'l2switch', model: 'c2960', x: 50, y: 10 },
    ],
    links: [{ a: ['R1', 'GigabitEthernet0/0'], b: ['SW1', 'g0/1'], kind: 'trunk' }],
  };
  it('shortens interface names', () => {
    expect(shortInterface('GigabitEthernet0/0')).toBe('G0/0');
    expect(shortInterface('fa0/24')).toBe('F0/24');
    expect(shortInterface('Serial0/0/0')).toBe('S0/0/0');
    expect(shortInterface('g0/0.10')).toBe('G0/0.10');
  });
  it('describes the topology in words', () => {
    expect(describeTopology(topo).join(' ')).toContain('trunk from R1 GigabitEthernet0/0 to SW1');
  });
  it('checks devices and interfaces', () => {
    expect(checkTopology(topo)).toEqual([]);
    expect(
      checkTopology({ ...topo, links: [{ a: ['R1', 'f0/1'], b: ['R9', 'g0/1'] }] }),
    ).toHaveLength(2);
  });
});
