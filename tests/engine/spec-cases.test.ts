import { describe, expect, it } from 'vitest';
import type { DeviceModel, IosMode } from '@/core/engine';
import { line, run } from './helpers';

/** Minimum engine test set from spec §5.9. */
interface Case {
  mode: IosMode;
  model?: DeviceModel;
  input: string;
  normalized?: string;
  modeAfter?: IosMode;
  errorClass?: string;
  message?: RegExp;
  caret?: number;
  misconception?: string;
}

const CASES: Case[] = [
  { mode: 'priv-exec', input: 'sh ip int br', normalized: 'show ip interface brief' },
  { mode: 'priv-exec', input: 'conf t', normalized: 'configure terminal', modeAfter: 'global' },
  {
    mode: 'priv-exec',
    input: 'c',
    errorClass: 'ambiguous',
    message: /^% Ambiguous command: {2}"c"$/,
  },
  { mode: 'config-if', input: 'no sh', normalized: 'no shutdown' },
  { mode: 'config-if', input: 'sw mo tr', normalized: 'switchport mode trunk' },
  {
    mode: 'config-if',
    input: 'switchport trunk allowed vlan 10, 20',
    errorClass: 'syntax',
    message: /Invalid input detected at '\^' marker/,
    // Caret under the space after the comma.
    caret: 'switchport trunk allowed vlan 10,'.length,
    misconception: 'M-ALLOWED-SPACES',
  },
  {
    mode: 'config-if',
    model: 'c2960',
    input: 'switchport trunk encapsulation dot1q',
    errorClass: 'syntax',
    caret: 'switchport trunk '.length,
    misconception: 'M-ENCAP-NOT-SUPPORTED',
  },
  {
    mode: 'config-if',
    model: 'c3560',
    input: 'switchport mode trunk',
    message: /^Command rejected: An interface whose trunk encapsulation is "Auto"/,
    misconception: 'M-TRUNK-ENCAP-AUTO',
  },
  {
    mode: 'global',
    input: 'int gig 0/1',
    normalized: 'interface GigabitEthernet0/1',
    modeAfter: 'config-if',
  },
  {
    mode: 'global',
    input: 'interface range f0/1 - 4 , f0/6',
    normalized: 'interface range FastEthernet0/1 - 4 , FastEthernet0/6',
    modeAfter: 'config-if-range',
  },
  {
    mode: 'config-if',
    model: 'isr2911',
    input: 'ip route 0.0.0.0 0.0.0.0 10.0.0.1',
    errorClass: 'wrong-mode',
    message: /global configuration mode; you are in interface configuration mode/,
  },
  {
    mode: 'config-if',
    input: 'do sh vlan br',
    normalized: 'do show vlan brief',
    modeAfter: 'config-if',
  },
  {
    mode: 'config-router',
    input: 'network 10.0.12.0 255.255.255.252 area 0',
    normalized: 'network 10.0.12.0 255.255.255.252 area 0',
    misconception: 'M-MASK-AS-WILDCARD',
  },
];

describe('spec §5.9 engine cases', () => {
  it.each(CASES)('$mode $model: $input', (c) => {
    const r = line(c.input, c.mode, c.model);
    if (c.normalized !== undefined) {
      expect(r.error).toBeUndefined();
      expect(r.parsed?.normalized).toBe(c.normalized);
    }
    if (c.modeAfter) expect(r.after.mode).toBe(c.modeAfter);
    if (c.errorClass) expect(r.error?.errorClass).toBe(c.errorClass);
    if (c.message) expect(r.error?.message).toMatch(c.message);
    if (c.caret !== undefined) expect(r.error?.caret).toBe(c.caret);
    if (c.misconception) expect(r.misconceptionIds).toContain(c.misconception);
    if (c.errorClass || c.message) expect(r.after).toEqual(r.before);
  });

  it('global: router ospf 1 then network … area 0 (mode-aware)', () => {
    const s = run('router ospf 1\nnetwork 10.0.12.0 0.0.0.3 area 0', 'global', 'isr2911');
    expect(s.lines.map((l) => l.error)).toEqual([undefined, undefined]);
    expect(s.lines[1]!.before).toMatchObject({ mode: 'config-router-ospf', context: '1' });
    expect(s.lines[1]!.parsed?.normalized).toBe('network 10.0.12.0 0.0.0.3 area 0');
    expect(s.lines[1]!.misconceptionIds).not.toContain('M-MASK-AS-WILDCARD');
  });

  it('network with a mask is not valid in global mode, only in router mode', () => {
    const r = line('network 10.0.12.0 0.0.0.3 area 0', 'global');
    expect(r.error?.errorClass).toBe('wrong-mode');
    expect(r.error?.correctMode).toBe('config-router');
  });

  it('c3560 accepts trunk mode once encapsulation is set first', () => {
    const s = run(
      'switchport trunk encapsulation dot1q\nswitchport mode trunk',
      'config-if',
      'c3560',
      'FastEthernet0/1',
    );
    expect(s.lines.map((l) => l.error)).toEqual([undefined, undefined]);
  });

  it('c2960 accepts trunk mode directly (802.1Q only)', () => {
    expect(line('switchport mode trunk', 'config-if', 'c2960').error).toBeUndefined();
  });
});
