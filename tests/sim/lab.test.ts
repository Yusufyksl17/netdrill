// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { defaultGrammar } from '@/core/engine';
import {
  evaluateCheck,
  Lab,
  LabConfigError,
  replayLab,
  taskResults,
  type LabLink,
  type LabSpec,
} from '@/core/sim';

const grammar = defaultGrammar();

const TWO_ROUTERS: LabLink[] = [
  { a: ['PC1', 'FastEthernet0'], b: ['R1', 'GigabitEthernet0/1'] },
  { a: ['R1', 'GigabitEthernet0/0'], b: ['R2', 'GigabitEthernet0/0'] },
  { a: ['R2', 'GigabitEthernet0/1'], b: ['PC2', 'FastEthernet0'] },
];

const ROAS: LabLink[] = [
  { a: ['R1', 'GigabitEthernet0/0'], b: ['SW1', 'GigabitEthernet0/1'] },
  { a: ['SW1', 'FastEthernet0/1'], b: ['PC1', 'FastEthernet0'] },
  { a: ['SW1', 'FastEthernet0/2'], b: ['PC2', 'FastEthernet0'] },
];

const SWITCHES: LabLink[] = [
  { a: ['SW1', 'GigabitEthernet0/1'], b: ['SW2', 'GigabitEthernet0/1'] },
  { a: ['SW1', 'FastEthernet0/1'], b: ['PC1', 'FastEthernet0'] },
];

const r1 = (extra: string[] = []) => [
  'hostname R1',
  'interface g0/1',
  'ip address 192.168.1.1 255.255.255.0',
  'no shutdown',
  ...extra,
];
const r2 = (extra: string[] = []) => [
  'hostname R2',
  'interface g0/0',
  'ip address 10.0.12.2 255.255.255.252',
  'no shutdown',
  'interface g0/1',
  'ip address 192.168.2.1 255.255.255.0',
  'no shutdown',
  'router ospf 1',
  'network 10.0.12.0 0.0.0.3 area 0',
  'network 192.168.2.0 0.0.0.255 area 0',
  ...extra,
];

function twoRouters(r1Extra: string[] = [], r2Extra: string[] = []) {
  return new Lab(
    {
      devices: {
        R1: { model: 'isr2911', initialConfig: r1(r1Extra) },
        R2: { model: 'isr2911', initialConfig: r2(r2Extra) },
      },
      links: TWO_ROUTERS,
    },
    grammar,
  );
}

/** Run lines on one device; return the outputs. */
function type(lab: Lab, device: string, lines: string[]) {
  return lines.map((l) => lab.run(device, l));
}

const R1_OSPF = [
  'enable',
  'configure terminal',
  'interface g0/0',
  'ip address 10.0.12.1 255.255.255.252',
  'no shutdown',
  'exit',
  'router ospf 1',
  'network 10.0.12.0 0.0.0.3 area 0',
  'network 192.168.1.0 0.0.0.255 area 0',
  'end',
];

describe('lab terminal', () => {
  it('starts at user EXEC, so enable and configure terminal come first (D-P7-02)', () => {
    const lab = twoRouters();
    expect(lab.prompt('R1')).toBe('R1>');
    expect(lab.run('R1', 'configure terminal').error).toBeDefined();
    type(lab, 'R1', ['enable', 'conf t']);
    expect(lab.prompt('R1')).toBe('R1(config)#');
    lab.run('R1', 'router ospf 1');
    expect(lab.prompt('R1')).toBe('R1(config-router)#');
  });

  it('refuses a global command typed in interface mode, and keeps the device unchanged', () => {
    const lab = twoRouters();
    type(lab, 'R1', ['enable', 'conf t', 'interface g0/0']);
    const out = lab.run('R1', 'ip route 0.0.0.0 0.0.0.0 10.0.12.2');
    expect(out.error?.message).toMatch(/global configuration mode/);
    expect(lab.devices.R1!.staticRoutes).toEqual([]);
  });

  it('reports a bad start-up configuration as a content error', () => {
    expect(
      () =>
        new Lab(
          {
            devices: { R1: { model: 'isr2911', initialConfig: ['interface g0/0', 'bogus'] } },
            links: [],
          },
          grammar,
        ),
    ).toThrow(LabConfigError);
  });

  it('prints copy running-config replies and says when an EXEC command is not simulated yet', () => {
    const lab = twoRouters();
    lab.run('R1', 'enable');
    expect(lab.run('R1', 'copy running-config startup-config').lines).toContain('[OK]');
    expect(lab.run('R1', 'ping 192.168.2.1').error?.message).toMatch(/does not simulate "ping"/);
  });
});

describe('interfaces and console messages', () => {
  it('brings a link up on both ends with LINK and LINEPROTO messages', () => {
    const lab = twoRouters();
    type(lab, 'R1', ['enable', 'conf t', 'interface g0/0']);
    const out = lab.run('R1', 'no shutdown');
    expect(out.lines).toEqual([
      '%LINK-5-CHANGED: Interface GigabitEthernet0/0, changed state to up',
      '%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/0, changed state to up',
    ]);
    expect(out.elsewhere.R2).toHaveLength(2);
  });

  it('shows show ip interface brief from the state', () => {
    const lab = twoRouters();
    const lines = lab.run('R1', 'show ip interface brief').lines;
    expect(lines[0]).toMatch(/^Interface\s+IP-Address\s+OK\? Method Status\s+Protocol$/);
    expect(lines).toContainEqual(
      expect.stringMatching(/^GigabitEthernet0\/1\s+192\.168\.1\.1\s+YES manual up\s+up$/),
    );
    expect(lines).toContainEqual(
      expect.stringMatching(
        /^GigabitEthernet0\/0\s+unassigned\s+YES unset\s+administratively down down$/,
      ),
    );
  });

  it('rejects a subnet that overlaps another interface', () => {
    const lab = twoRouters();
    type(lab, 'R1', ['enable', 'conf t', 'interface g0/0', 'no shutdown']);
    expect(lab.run('R1', 'ip address 192.168.1.5 255.255.255.0').error?.message).toMatch(
      /overlaps with GigabitEthernet0\/1/,
    );
  });

  it('accepts an overlapping subnet on a shut interface', () => {
    const lab = twoRouters();
    type(lab, 'R1', ['enable', 'conf t', 'interface g0/0']);
    expect(lab.run('R1', 'ip address 192.168.1.5 255.255.255.0').error).toBeUndefined();
  });
});

describe('OSPF', () => {
  it('forms a FULL adjacency, with ADJCHG on both routers and O routes', () => {
    const lab = twoRouters();
    const outs = type(lab, 'R1', R1_OSPF);
    const adj = outs.find((o) => o.lines.some((l) => l.includes('ADJCHG')))!;
    expect(adj.lines[0]).toBe(
      '%OSPF-5-ADJCHG: Process 1, Nbr 192.168.2.1 on GigabitEthernet0/0 from LOADING to FULL, Loading Done',
    );
    expect(adj.elsewhere.R2![0]).toMatch(/Nbr 192\.168\.1\.1 .* to FULL/);

    const route = lab.run('R1', 'show ip route').lines;
    expect(route).toContain(
      'O     192.168.2.0/24 [110/2] via 10.0.12.2, 00:00:12, GigabitEthernet0/0',
    );
    const nbr = lab.run('R1', 'show ip ospf neighbor').lines;
    expect(nbr[1]).toMatch(
      /^192\.168\.2\.1\s+1\s+FULL\/DR\s+\S+\s+10\.0\.12\.2\s+GigabitEthernet0\/0$/,
    );

    const views = lab.views();
    expect(views.R1!.ospfNeighbors).toEqual(['R2']);
    expect(views.R1!.routerId).toEqual({ 1: '192.168.1.1' });
  });

  it('uses the protocol router mode: RIP commands are refused under router ospf', () => {
    const lab = twoRouters();
    type(lab, 'R1', ['enable', 'conf t', 'router ospf 1']);
    expect(lab.mode('R1')).toBe('config-router-ospf');
    expect(lab.run('R1', 'version 2').error).toBeDefined();
  });

  it('has no adjacency on a passive interface, and comes up after no passive-interface', () => {
    const lab = twoRouters([], ['passive-interface g0/0']);
    type(lab, 'R1', R1_OSPF);
    expect(lab.views().R1!.ospfNeighbors).toEqual([]);
    expect(lab.run('R1', 'show ip ospf neighbor').lines).toEqual([]);
    const out = type(lab, 'R2', ['enable', 'conf t', 'router ospf 1', 'no passive-interface g0/0']);
    expect(out[3]!.lines.some((l) => l.includes('to FULL'))).toBe(true);
    expect(lab.views().R2!.ospfNeighbors).toEqual(['R1']);
  });

  it('has no adjacency when the areas differ', () => {
    const lab = twoRouters();
    type(
      lab,
      'R1',
      R1_OSPF.map((l) => l.replace('0.0.0.3 area 0', '0.0.0.3 area 1')),
    );
    expect(lab.views().R1!.ospfNeighbors).toEqual([]);
    expect(lab.views().R1!.ospfInterfaces['GigabitEthernet0/0']?.area).toBe(1);
  });

  it('brings the neighbor down when its network no longer matches', () => {
    const lab = twoRouters();
    type(lab, 'R1', R1_OSPF);
    type(lab, 'R1', ['conf t', 'interface g0/0']);
    const out = lab.run('R1', 'ip address 10.0.12.5 255.255.255.0');
    expect(out.lines[0]).toMatch(/from FULL to DOWN/);
    expect(out.elsewhere.R2![0]).toMatch(/from FULL to DOWN, Neighbor Down: Dead timer expired/);
  });
});

describe('generated OSPF outputs (Phase 9)', () => {
  const ready = () => {
    const lab = twoRouters(['interface loopback0', 'ip address 1.1.1.1 255.255.255.255']);
    type(lab, 'R1', [...R1_OSPF.slice(0, -1), 'passive-interface g0/1', 'end']);
    lab.run('R2', 'enable');
    return lab;
  };

  it('lists every OSPF interface with its state in show ip ospf interface brief', () => {
    const lab = ready();
    expect(lab.run('R1', 'show ip ospf interface brief').lines).toEqual([
      'Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C',
      'Gi0/0        1     0               10.0.12.1/30       1     BDR   1/1',
      'Gi0/1        1     0               192.168.1.1/24     1     DR    0/0',
    ]);
  });

  it('shows DR, BDR, timers and the passive state per interface', () => {
    const lab = ready();
    const link = lab.run('R1', 'show ip ospf interface g0/0').lines;
    expect(link).toContain('  Transmit Delay is 1 sec, State BDR, Priority 1');
    expect(link).toContain('  Designated Router (ID) 192.168.2.1, Interface address 10.0.12.2');
    expect(link).toContain('    Adjacent with neighbor 192.168.2.1  (Designated Router)');
    const lan = lab.run('R1', 'show ip ospf int g0/1').lines;
    expect(lan).toContain('    No Hellos (Passive interface)');
    expect(lan).toContain('  Neighbor Count is 0, Adjacent neighbor count is 0');
    expect(lab.run('R1', 'show ip ospf interface g0/2').lines).toEqual([
      '%OSPF: OSPF not enabled on GigabitEthernet0/2',
    ]);
  });

  it('changes after a fix: the timers line and the neighbor count follow the configuration', () => {
    const lab = ready();
    type(lab, 'R1', ['conf t', 'interface g0/0', 'ip ospf hello-interval 5', 'end']);
    const out = lab.run('R1', 'show ip ospf interface g0/0').lines;
    expect(out).toContain('  Timer intervals configured, Hello 5, Dead 20, Wait 20, Retransmit 5');
    expect(out).toContain('  Neighbor Count is 0, Adjacent neighbor count is 0');
  });

  it('prints show ip protocols with networks, passive interfaces and sources', () => {
    const lab = ready();
    const out = lab.run('R1', 'show ip protocols').lines;
    expect(out[0]).toBe('Routing Protocol is "ospf 1"');
    expect(out).toContain('    192.168.1.0 0.0.0.255 area 0');
    expect(out).toContain('  Passive Interface(s):');
    expect(out).toContain('    192.168.2.1          110      00:00:12');
    expect(out.at(-1)).toBe('  Distance: (default is 110)');
  });
});

describe('static routes', () => {
  it('installs a route whose next hop is on a connected network, and not one that is not', () => {
    const lab = twoRouters([
      'interface g0/0',
      'ip address 10.0.12.1 255.255.255.252',
      'no shutdown',
    ]);
    type(lab, 'R1', ['enable', 'conf t']);
    lab.run('R1', 'ip route 172.16.0.0 255.255.0.0 10.0.99.1');
    lab.run('R1', 'ip route 0.0.0.0 0.0.0.0 10.0.12.2');
    const routes = lab.views().R1!.routes;
    expect(routes).toContainEqual(expect.objectContaining({ code: 'S', prefix: '0.0.0.0' }));
    expect(routes.find((r) => r.prefix === '172.16.0.0')).toBeUndefined();
    expect(lab.devices.R1!.staticRoutes).toHaveLength(2);
    const show = lab.run('R1', 'do show ip route').lines;
    expect(show[0]).toBe('Gateway of last resort is 10.0.12.2 to network 0.0.0.0');
    expect(show[2]).toBe('S*    0.0.0.0/0 [1/0] via 10.0.12.2');
  });

  it('refuses a mask that does not fit the network', () => {
    const lab = twoRouters();
    type(lab, 'R1', ['enable', 'conf t']);
    expect(lab.run('R1', 'ip route 192.168.2.1 255.255.255.0 10.0.12.2').error?.message).toBe(
      '%Inconsistent address and mask',
    );
  });

  it('keeps a floating static route out of the table while the primary is there', () => {
    const lab = twoRouters([
      'interface g0/0',
      'ip address 10.0.12.1 255.255.255.252',
      'no shutdown',
    ]);
    type(lab, 'R1', ['enable', 'conf t']);
    lab.run('R1', 'ip route 192.168.2.0 255.255.255.0 10.0.12.2');
    lab.run('R1', 'ip route 192.168.2.0 255.255.255.0 192.168.1.254 5');
    const hits = lab.views().R1!.routes.filter((r) => r.prefix === '192.168.2.0');
    expect(hits).toEqual([expect.objectContaining({ code: 'S', nextHops: ['10.0.12.2'] })]);
  });
});

describe('switching', () => {
  const sw = (model: 'c2960' | 'c3560', cfg: string[] = []): LabSpec => ({
    devices: {
      SW1: { model, initialConfig: ['hostname SW1', ...cfg] },
      SW2: { model: 'c2960', initialConfig: ['hostname SW2'] },
    },
    links: SWITCHES,
  });

  it('creates a missing access VLAN, as IOS says', () => {
    const lab = new Lab(sw('c2960'), grammar);
    type(lab, 'SW1', ['enable', 'conf t', 'interface f0/1', 'switchport mode access']);
    expect(lab.run('SW1', 'switchport access vlan 30').lines).toEqual([
      '% Access VLAN does not exist. Creating vlan 30',
    ]);
    expect(lab.views().SW1!.accessPorts[30]).toEqual(['FastEthernet0/1']);
  });

  it('does not trunk with DTP dynamic auto on both ends, and does with mode trunk on one', () => {
    const lab = new Lab(sw('c2960'), grammar);
    expect(lab.views().SW1!.trunks).toEqual([]);
    type(lab, 'SW1', ['enable', 'conf t', 'interface g0/1', 'switchport mode trunk']);
    expect(lab.views().SW1!.trunks).toEqual(['GigabitEthernet0/1']);
    expect(lab.views().SW2!.trunks).toEqual(['GigabitEthernet0/1']);
  });

  it('refuses mode trunk on a 3560 until the encapsulation is set', () => {
    const lab = new Lab(sw('c3560'), grammar);
    type(lab, 'SW1', ['enable', 'conf t', 'interface g0/1']);
    expect(lab.run('SW1', 'switchport mode trunk').error).toBeDefined();
    lab.run('SW1', 'switchport trunk encapsulation dot1q');
    expect(lab.run('SW1', 'switchport mode trunk').error).toBeUndefined();
  });

  it('refuses an IP address on a layer 2 port of a 3560', () => {
    const lab = new Lab(sw('c3560'), grammar);
    type(lab, 'SW1', ['enable', 'conf t', 'interface g0/1']);
    expect(lab.run('SW1', 'ip address 10.0.0.1 255.255.255.0').error?.message).toBe(
      "% Invalid input detected at '^' marker.",
    );
    lab.run('SW1', 'no switchport');
    expect(lab.run('SW1', 'ip address 10.0.0.1 255.255.255.0').error).toBeUndefined();
  });

  it('keeps the allowed VLAN list', () => {
    const lab = new Lab(sw('c2960'), grammar);
    type(lab, 'SW1', [
      'enable',
      'conf t',
      'vlan 10',
      'vlan 20',
      'interface g0/1',
      'switchport mode trunk',
      'switchport trunk allowed vlan 10,20',
      'switchport trunk allowed vlan add 30',
      'switchport trunk allowed vlan remove 20',
    ]);
    expect(lab.views().SW1!.trunkVlans['GigabitEthernet0/1']).toEqual([10, 30]);
    expect(lab.run('SW1', 'do show interfaces trunk').lines.join('\n')).toMatch(/10,30/);
  });

  it('refuses to delete VLAN 1', () => {
    const lab = new Lab(sw('c2960'), grammar);
    type(lab, 'SW1', ['enable', 'conf t']);
    expect(lab.run('SW1', 'no vlan 1').error?.message).toBe('%Default VLAN 1 may not be deleted.');
  });
});

describe('router on a stick', () => {
  const spec: LabSpec = {
    devices: {
      R1: { model: 'isr2911', initialConfig: ['hostname R1'] },
      SW1: {
        model: 'c2960',
        initialConfig: [
          'hostname SW1',
          'vlan 10',
          'vlan 20',
          'interface g0/1',
          'switchport mode trunk',
        ],
      },
    },
    links: ROAS,
  };

  it('shows each subinterface with its VLAN and address', () => {
    const lab = replayLab(spec, grammar, {
      R1: [
        'enable',
        'conf t',
        'interface g0/0',
        'no shutdown',
        'interface g0/0.10',
        'encapsulation dot1q 10',
        'ip address 192.168.10.1 255.255.255.0',
        'end',
      ],
    });
    const view = lab.views().R1!;
    expect(view.subinterfaces).toEqual([
      {
        intf: 'GigabitEthernet0/0.10',
        vlan: 10,
        native: false,
        address: '192.168.10.1',
        mask: '255.255.255.0',
      },
    ]);
    expect(view.linkUp).toContain('GigabitEthernet0/0.10');
  });

  it('wants encapsulation before an IP address on a subinterface', () => {
    const lab = new Lab(spec, grammar);
    type(lab, 'R1', ['enable', 'conf t', 'interface g0/0.10']);
    expect(lab.run('R1', 'ip address 192.168.10.1 255.255.255.0').error).toBeDefined();
  });
});

describe('stored outputs (troubleshoot labs)', () => {
  it('prints a stored output, and says when the device has changed since', () => {
    const lab = new Lab(
      {
        devices: {
          R1: {
            model: 'isr2911',
            initialConfig: ['hostname R1'],
            outputs: [{ command: 'show ip protocols', lines: ['Routing Protocol is "ospf 1"'] }],
          },
        },
        links: [],
      },
      grammar,
    );
    lab.run('R1', 'enable');
    expect(lab.run('R1', 'show ip protocols').lines).toEqual(['Routing Protocol is "ospf 1"']);
    type(lab, 'R1', ['conf t', 'hostname R9', 'end']);
    expect(lab.run('R1', 'show ip protocols').lines.at(-1)).toMatch(/saved before your changes/);
  });

  it('lists the outputs it has for an unknown show command', () => {
    const lab = twoRouters();
    const lines = lab.run('R1', 'show version').lines;
    expect(lines[0]).toMatch(/no output for that command/);
    expect(lines).toContain('  show ip interface brief');
  });
});

describe('checks', () => {
  it('evaluates eq, includes, exists and absent on a view', () => {
    const lab = twoRouters();
    type(lab, 'R1', R1_OSPF);
    const views = lab.views();
    expect(evaluateCheck({ device: 'R1', path: ['hostname'], op: 'eq', value: 'r1' }, views)).toBe(
      true,
    );
    expect(
      evaluateCheck(
        { device: 'R1', path: ['ospfInterfaces', 'GigabitEthernet0/0'], op: 'includes', value: {} },
        views,
      ),
    ).toBe(false);
    expect(
      evaluateCheck(
        {
          device: 'R1',
          path: ['ospfInterfaces', 'GigabitEthernet0/0', 'area'],
          op: 'eq',
          value: '0',
        },
        views,
      ),
    ).toBe(true);
    expect(
      evaluateCheck(
        {
          device: 'R1',
          path: ['routes'],
          op: 'includes',
          value: { code: 'O', prefix: '192.168.2.0' },
        },
        views,
      ),
    ).toBe(true);
    expect(evaluateCheck({ device: 'R1', path: ['ospf', '2'], op: 'absent' }, views)).toBe(true);
    expect(evaluateCheck({ device: 'R3', path: ['hostname'], op: 'exists' }, views)).toBe(false);
  });

  it('marks each task on its own', () => {
    const lab = twoRouters();
    type(lab, 'R1', R1_OSPF.slice(0, 6));
    expect(
      taskResults(lab, [
        {
          id: 'ip',
          checks: [{ device: 'R1', path: ['linkUp'], op: 'includes', value: 'GigabitEthernet0/0' }],
        },
        {
          id: 'ospf',
          checks: [{ device: 'R1', path: ['ospfNeighbors'], op: 'includes', value: 'R2' }],
        },
      ]),
    ).toEqual({ ip: true, ospf: false });
  });
});
