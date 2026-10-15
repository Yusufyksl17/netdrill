import { describe, expect, it } from 'vitest';
import type { IosMode } from '@/core/engine';
import { line } from './helpers';

/** Common abbreviations the engine MUST accept (spec App. C.1). */
const CASES: [IosMode, string, string][] = [
  ['user-exec', 'en', 'enable'],
  ['priv-exec', 'conf t', 'configure terminal'],
  ['priv-exec', 'sh run', 'show running-config'],
  ['priv-exec', 'sh start', 'show startup-config'],
  ['priv-exec', 'sh ip int br', 'show ip interface brief'],
  ['priv-exec', 'sh vlan br', 'show vlan brief'],
  ['priv-exec', 'sh int trunk', 'show interfaces trunk'],
  ['priv-exec', 'sh span vlan 10', 'show spanning-tree vlan 10'],
  ['priv-exec', 'sh ether summ', 'show etherchannel summary'],
  ['priv-exec', 'sh ip ospf nei', 'show ip ospf neighbor'],
  ['priv-exec', 'sh ip prot', 'show ip protocols'],
  ['priv-exec', 'copy run start', 'copy running-config startup-config'],
  ['priv-exec', 'wr', 'write memory'],
  ['global', 'int g0/1', 'interface GigabitEthernet0/1'],
  ['global', 'int gig 0/1', 'interface GigabitEthernet0/1'],
  ['global', 'int ra f0/1 - 4', 'interface range FastEthernet0/1 - 4'],
  ['config-if', 'no sh', 'no shutdown'],
  ['config-if', 'sw mo acc', 'switchport mode access'],
  ['config-if', 'sw acc vlan 10', 'switchport access vlan 10'],
  ['config-if', 'sw mo tr', 'switchport mode trunk'],
  ['config-if', 'do sh ip int br', 'do show ip interface brief'],
  ['global', 'do sh ip int br', 'do show ip interface brief'],
  ['config-vlan', 'do sh ip int br', 'do show ip interface brief'],
];

describe('spec App. C.1 abbreviations', () => {
  it.each(CASES)('%s: %s', (mode, input, expected) => {
    const r = line(input, mode);
    expect(r.error).toBeUndefined();
    expect(r.parsed?.normalized).toBe(expected);
  });

  it('accepts keywords in any case and extra spaces', () => {
    expect(line('SH   IP INT   BR', 'priv-exec').parsed?.normalized).toBe(
      'show ip interface brief',
    );
  });

  it('strips a pasted prompt', () => {
    expect(line('SW1(config-if)# switchport mode access', 'config-if').parsed?.normalized).toBe(
      'switchport mode access',
    );
    expect(line('R1#sh ip int br', 'priv-exec').parsed?.normalized).toBe('show ip interface brief');
  });

  it('reports ambiguous and incomplete abbreviations', () => {
    const r = line('sw mo d', 'config-if');
    expect(r.error?.errorClass).toBe('incomplete');
    const amb = line('e', 'user-exec');
    expect(amb.error?.message).toBe('% Ambiguous command:  "e"');
  });

  it('prefers an exact keyword over longer ones', () => {
    // "vlan" is both a full keyword and the start of nothing else at that position.
    expect(line('show vlan', 'priv-exec').parsed?.normalized).toBe('show vlan');
  });

  it('reports incomplete commands', () => {
    expect(line('switchport access vlan', 'config-if').error?.message).toBe(
      '% Incomplete command.',
    );
  });

  it('reports a known IOS keyword that NetDrill does not simulate', () => {
    expect(line('ping 10.0.0.1', 'priv-exec').error?.errorClass).toBe('not-supported');
  });

  it('treats an unknown single word in EXEC mode as a host name (App. E)', () => {
    expect(line('foo', 'user-exec').error?.message).toBe(
      '% Unknown command or computer name, or unable to find computer address',
    );
  });
});
