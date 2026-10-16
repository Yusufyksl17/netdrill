import { describe, expect, it } from 'vitest';
import {
  completeLine,
  defaultGrammar,
  helpAt,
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
