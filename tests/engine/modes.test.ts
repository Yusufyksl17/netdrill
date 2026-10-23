import { describe, expect, it } from 'vitest';
import { prompt } from '@/core/engine';
import { run } from './helpers';

const modes = (input: string, from: Parameters<typeof run>[1] = 'user-exec') =>
  run(input, from).lines.map((l) => l.after.mode);

describe('mode tracker (spec §5.4)', () => {
  it('walks enable → configure terminal → interface → exit → end → disable', () => {
    expect(modes('en\nconf t\nint g0/1\nexit\nint g0/2\nend\ndisable')).toEqual([
      'priv-exec',
      'global',
      'config-if',
      'global',
      'config-if',
      'priv-exec',
      'user-exec',
    ]);
  });

  it('treats Ctrl+Z text as end', () => {
    expect(modes('vlan 10\n^Z', 'global')).toEqual(['config-vlan', 'priv-exec']);
  });

  it('jumps from one config sub-mode straight to another', () => {
    const s = run('interface g0/1\nvlan 20\nname HR\nrouter ospf 1', 'global');
    expect(s.lines.map((l) => l.after.mode)).toEqual([
      'config-if',
      'config-vlan',
      'config-vlan',
      'config-router-ospf',
    ]);
    expect(s.lines[2]!.before.context).toBe('20');
    expect(s.lines[1]!.viaGlobal).toBe(true);
  });

  it('enters subinterface mode for a dotted interface', () => {
    const s = run('interface g0/0.10\nencapsulation dot1q 10', 'global', 'isr2911');
    expect(s.lines[0]!.after.mode).toBe('config-subif');
    expect(s.lines[1]!.error).toBeUndefined();
  });

  it('changes the prompt when the hostname changes', () => {
    const s = run('hostname CORE-SW\nint g0/1', 'global');
    expect(prompt(s.final)).toBe('CORE-SW(config-if)#');
  });

  it('builds IOS prompts for every mode', () => {
    expect(prompt({ hostname: 'R1', mode: 'user-exec' })).toBe('R1>');
    expect(prompt({ hostname: 'R1', mode: 'priv-exec' })).toBe('R1#');
    expect(prompt({ hostname: 'R1', mode: 'config-subif' })).toBe('R1(config-subif)#');
    expect(prompt({ hostname: 'SW1', mode: 'config-if-range' })).toBe('SW1(config-if-range)#');
  });

  it('flags show in config mode and keeps the mode', () => {
    const s = run('show vlan brief', 'config-vlan');
    expect(s.lines[0]!.error?.correctMode).toBe('priv-exec');
    expect(s.lines[0]!.misconceptionIds).toContain('M-SHOW-IN-CONFIG');
    expect(s.final.mode).toBe('config-vlan');
  });

  it('keeps the mode when a line fails', () => {
    expect(modes('conf t\nvlan\nvlan 10', 'priv-exec')).toEqual([
      'global',
      'global',
      'config-vlan',
    ]);
  });

  it('applies output filters to show commands only', () => {
    const s = run('sh run | sec interface\nconf t | i x', 'priv-exec');
    expect(s.lines[0]!.parsed?.normalized).toBe('show running-config | section interface');
    expect(s.lines[1]!.error?.errorClass).toBe('syntax');
  });
});
