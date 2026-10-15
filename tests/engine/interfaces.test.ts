import { describe, expect, it } from 'vitest';
import { parseInterface, parseInterfaceRange } from '@/core/engine';
import { line } from './helpers';

describe('interface names (spec App. C.2)', () => {
  it.each([
    ['g0/1', 'GigabitEthernet0/1'],
    ['Gi0/1', 'GigabitEthernet0/1'],
    ['gig 0/1', 'GigabitEthernet0/1'],
    ['GigabitEthernet0/1', 'GigabitEthernet0/1'],
    ['f0/1', 'FastEthernet0/1'],
    ['fa 0/24', 'FastEthernet0/24'],
    ['e0/0', 'Ethernet0/0'],
    ['te1/0/1', 'TenGigabitEthernet1/0/1'],
    ['s0/0/0', 'Serial0/0/0'],
    ['lo0', 'Loopback0'],
    ['loopback 1', 'Loopback1'],
    ['po1', 'Port-channel1'],
    ['port-channel 2', 'Port-channel2'],
    ['vl10', 'Vlan10'],
    ['vlan 10', 'Vlan10'],
    ['g0/0.10', 'GigabitEthernet0/0.10'],
  ])('%s → %s (no model)', (input, canonical) => {
    expect(parseInterface(input)?.canonical).toBe(canonical);
  });

  it('rejects names that are not interface types', () => {
    expect(parseInterface('t0/1')).toBeUndefined();
    expect(parseInterface('x0/1')).toBeUndefined();
    expect(parseInterface('g')).toBeUndefined();
  });

  it('only accepts interfaces that exist on the device model', () => {
    expect(parseInterface('f0/1', 'c2960')?.canonical).toBe('FastEthernet0/1');
    expect(parseInterface('f0/25', 'c2960')).toBeUndefined();
    expect(parseInterface('g0/3', 'c2960')).toBeUndefined();
    expect(parseInterface('f0/1', 'c3650')).toBeUndefined();
    expect(parseInterface('g1/0/24', 'c3650')?.canonical).toBe('GigabitEthernet1/0/24');
    expect(parseInterface('g1/1/4', 'c3650')?.canonical).toBe('GigabitEthernet1/1/4');
    expect(parseInterface('g0/0', 'isr2911')?.canonical).toBe('GigabitEthernet0/0');
    expect(parseInterface('g0/0/1', 'isr4321')?.canonical).toBe('GigabitEthernet0/0/1');
    expect(parseInterface('vlan 10', 'isr2911')).toBeUndefined();
  });

  it('accepts subinterfaces only on routers', () => {
    expect(parseInterface('g0/0.10', 'isr2911')?.canonical).toBe('GigabitEthernet0/0.10');
    expect(parseInterface('g0/1.10', 'c2960')).toBeUndefined();
  });

  it('gives % Invalid input for an interface missing on the model', () => {
    const r = line('interface f0/1', 'global', 'c3650');
    expect(r.error?.message).toBe("% Invalid input detected at '^' marker.");
    expect(r.error?.caret).toBe('interface '.length);
  });
});

describe('interface ranges', () => {
  it.each([
    ['f0/1 - 4', 'FastEthernet0/1 - 4'],
    ['f0/1-4', 'FastEthernet0/1 - 4'],
    ['f0/1 - 4 , f0/6', 'FastEthernet0/1 - 4 , FastEthernet0/6'],
    ['g1/0/1 - 2 , g1/0/5', 'GigabitEthernet1/0/1 - 2 , GigabitEthernet1/0/5'],
  ])('%s → %s', (input, canonical) => {
    expect(parseInterfaceRange(input)).toBe(canonical);
  });

  it('rejects reversed or out-of-model ranges', () => {
    expect(parseInterfaceRange('f0/4 - 1')).toBeUndefined();
    expect(parseInterfaceRange('f0/20 - 30', 'c2960')).toBeUndefined();
    expect(parseInterfaceRange('f0/1 ,')).toBeUndefined();
  });

  it('enters interface range mode', () => {
    expect(line('int range g1/0/1 - 2', 'global', 'c3650').after.mode).toBe('config-if-range');
  });

  it('accepts interface commands in interface range mode', () => {
    expect(line('sw mo acc', 'config-if-range').parsed?.normalized).toBe('switchport mode access');
  });
});
