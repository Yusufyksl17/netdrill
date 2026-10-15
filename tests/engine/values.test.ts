import { describe, expect, it } from 'vitest';
import {
  VALUE_PARSERS,
  isContiguousMask,
  isContiguousWildcard,
  ipv4ToNumber,
} from '@/core/engine/values';
import { line } from './helpers';

describe('values', () => {
  it('normalises IPv4 addresses numerically', () => {
    expect(VALUE_PARSERS.ipv4!('010.000.001.001')).toEqual({ ok: true, value: '10.0.1.1' });
    expect(VALUE_PARSERS.ipv4!('10.0.0.256').ok).toBe(false);
    expect(VALUE_PARSERS.ipv4!('10.0.0').ok).toBe(false);
  });

  it('validates VLAN lists (no spaces, ranges, 1–4094)', () => {
    expect(VALUE_PARSERS['vlan-list']!('10,20,30-40').ok).toBe(true);
    expect(VALUE_PARSERS['vlan-list']!('10,')).toEqual({ ok: false, offset: 3 });
    expect(VALUE_PARSERS['vlan-list']!('0').ok).toBe(false);
    expect(VALUE_PARSERS['vlan-list']!('4095').ok).toBe(false);
    expect(VALUE_PARSERS['vlan-list']!('20-10').ok).toBe(false);
  });

  it('validates VLAN ids', () => {
    expect(VALUE_PARSERS['vlan-id']!('4094').ok).toBe(true);
    expect(VALUE_PARSERS['vlan-id']!('4095').ok).toBe(false);
    expect(line('vlan 5000', 'global').error?.errorClass).toBe('syntax');
  });

  it('tells masks from wildcards', () => {
    const n = (s: string) => ipv4ToNumber(s)!;
    expect(isContiguousMask(n('255.255.255.252'))).toBe(true);
    expect(isContiguousWildcard(n('255.255.255.252'))).toBe(false);
    expect(isContiguousWildcard(n('0.0.0.3'))).toBe(true);
    expect(isContiguousMask(n('255.0.255.0'))).toBe(false);
  });

  it('keeps names and passwords as typed', () => {
    expect(line('name Sales_Team', 'config-vlan').parsed?.normalized).toBe('name Sales_Team');
    expect(line('vtp password CiScO', 'global').parsed?.normalized).toBe('vtp password CiScO');
    expect(line('description To R2 uplink', 'config-if').parsed?.normalized).toBe(
      'description To R2 uplink',
    );
  });
});
