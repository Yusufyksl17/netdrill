import { describe, expect, it } from 'vitest';
import {
  completeLine,
  defaultGrammar,
  helpAt,
  resolveLine,
  type DeviceModel,
  type IosMode,
} from '@/core/engine';

const grammar = defaultGrammar();
const complete = (line: string, mode: IosMode, model?: DeviceModel) =>
  completeLine(line, { grammar, mode, model });

describe('Tab completion (spec §5.6)', () => {
  it('completes a unique keyword prefix', () => {
    expect(complete('sw', 'config-if').line).toBe('switchport ');
    expect(complete('switchport mo', 'config-if').line).toBe('switchport mode ');
    expect(complete('sw mo tr', 'config-if').line).toBe('sw mo trunk ');
    expect(complete('conf', 'priv-exec').line).toBe('configure ');
    expect(complete('configure t', 'priv-exec').line).toBe('configure terminal ');
  });

  it('does not complete an ambiguous prefix and lists the candidates', () => {
    const r = complete('c', 'priv-exec');
    expect(r.completed).toBe(false);
    expect(r.line).toBe('c');
    expect(r.candidates.length).toBeGreaterThan(1);
    expect(r.candidates).toContain('configure');
  });

  it('completes the exec command after do in configuration modes', () => {
    expect(complete('do sho', 'global').line).toBe('do show ');
    expect(complete('do show ru', 'global').line).toBe('do show running-config ');
    expect(complete('do sh vl', 'config-if', 'c2960').line).toBe('do sh vlan ');
    expect(complete('do', 'global').line).toBe('do ');
    expect(complete('do ', 'global').completed).toBe(false);
    expect(helpAt('do show ', { grammar, mode: 'global' })).toContain('running-config');
    expect(helpAt('do ', { grammar, mode: 'global' })).toContain('show');
    expect(helpAt('do sh', { grammar, mode: 'global' })).toEqual(['show']);
  });

  it('adds a space after a complete keyword', () => {
    expect(complete('vlan', 'global').line).toBe('vlan ');
  });

  it('never completes arguments, trailing spaces or unknown words', () => {
    expect(complete('vlan 1', 'global').completed).toBe(false);
    expect(complete('switchport ', 'config-if').completed).toBe(false);
    expect(complete('xyz', 'global').completed).toBe(false);
    expect(complete('', 'global').completed).toBe(false);
  });

  it('completes after an interface argument and after no', () => {
    expect(complete('interface g0/1', 'global').completed).toBe(false);
    expect(complete('no sh', 'config-if').candidates).toContain('shutdown');
    expect(complete('show vl', 'priv-exec', 'c2960').line).toBe('show vlan ');
    expect(complete('show vlan br', 'priv-exec', 'c2960').line).toBe('show vlan brief ');
  });

  it('respects the device model', () => {
    // `show vlans` exists only on routers, so `show vl` is ambiguous without a model.
    expect(complete('show vl', 'priv-exec').completed).toBe(false);
    expect(complete('switchport trunk enc', 'config-if', 'c3560').line).toBe(
      'switchport trunk encapsulation ',
    );
  });
});

describe('interface types in Tab and ?', () => {
  const opts = (mode: IosMode, model?: DeviceModel) => ({ grammar, mode, model });

  it('completes an interface type to its full name with no space', () => {
    expect(complete('interface port', 'global', 'c2960').line).toBe('interface Port-channel');
    expect(complete('int po', 'global').line).toBe('int Port-channel');
    expect(complete('interface g', 'global', 'isr4321').line).toBe('interface GigabitEthernet');
    expect(complete('interface lo', 'global').line).toBe('interface Loopback');
    expect(complete('interface range fa', 'global', 'c2960').line).toBe(
      'interface range FastEthernet',
    );
    expect(complete('show interfaces vl', 'priv-exec', 'c2960').line).toBe('show interfaces Vlan');
  });

  it('does not complete a prefix the parser would not accept', () => {
    // `p` is shorter than the accepted `po` (spec App. C.2).
    expect(complete('interface p', 'global').completed).toBe(false);
    expect(complete('interface Port-channel', 'global').completed).toBe(false);
  });

  it('respects the device model', () => {
    // Routers in NetDrill have no Port-channel.
    expect(complete('interface port', 'global', 'isr4321').completed).toBe(false);
    expect(helpAt('interface port', opts('global', 'isr4321'))).toEqual([]);
  });

  it('lists matching types for a partial word and all types after a space', () => {
    expect(helpAt('interface port', opts('global', 'c2960'))).toEqual(['Port-channel']);
    const all = helpAt('interface ', opts('global', 'c2960'));
    expect(all).toEqual(expect.arrayContaining(['range', 'FastEthernet', 'Port-channel', 'Vlan']));
    expect(all).not.toContain('Serial');
    expect(all).not.toContain('<interface>');
    expect(helpAt('interface gig ', opts('global', 'c2960'))).toEqual(['<number>']);
  });

  it('parses the completed type with the number', () => {
    const line = `${complete('interface port', 'global', 'c2960').line}5`;
    const r = resolveLine(line, opts('global', 'c2960'));
    expect(r.ok && r.normalized).toBe('interface Port-channel5');
  });
});

describe('? help (spec §5.6)', () => {
  const help = (line: string, mode: IosMode) => helpAt(line, { grammar, mode, model: 'c2960' });

  it('lists the next keywords after a space', () => {
    expect(help('switchport mode ', 'config-if')).toEqual(
      expect.arrayContaining(['access', 'trunk']),
    );
  });

  it('lists argument placeholders and <cr>', () => {
    expect(help('vlan ', 'global').some((w) => w.startsWith('<'))).toBe(true);
    expect(help('switchport mode trunk ', 'config-if')).toContain('<cr>');
  });

  it('lists the keywords that start with a partial word', () => {
    expect(help('sh', 'config-if')).toContain('shutdown');
  });
});
