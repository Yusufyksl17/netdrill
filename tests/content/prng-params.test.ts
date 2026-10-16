// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  createRng,
  derive,
  fill,
  generateParams,
  hashString,
  makeVariant,
  placeholders,
  RESERVED_VLANS,
  substitute,
  variantSeed,
} from '@/core/content';

describe('prng', () => {
  it('hashes strings with FNV-1a', () => {
    expect(hashString('')).toBe(0x811c9dc5);
    expect(hashString('a')).toBe(0xe40c292c);
  });

  it('seeds an attempt from the question id and the attempt counter', () => {
    expect(variantSeed('vlans.x.type.001', 3)).toBe(hashString('vlans.x.type.001:3'));
    expect(variantSeed('vlans.x.type.001', 3)).not.toBe(variantSeed('vlans.x.type.001', 4));
  });

  it('is deterministic for a seed and stays inside the range', () => {
    const a = createRng(42);
    const b = createRng(42);
    const xs = Array.from({ length: 200 }, () => a.int(5, 9));
    expect(xs).toEqual(Array.from({ length: 200 }, () => b.int(5, 9)));
    expect(Math.min(...xs)).toBe(5);
    expect(Math.max(...xs)).toBe(9);
  });
});

describe('params', () => {
  it('never generates the reserved VLANs 1002–1005', () => {
    const template = { params: { v: { kind: 'vlanId' as const, min: 1000, max: 1007 } } };
    const seen = new Set<string>();
    for (let seed = 0; seed < 300; seed++) seen.add(generateParams(template, seed).v!);
    for (const r of RESERVED_VLANS) expect(seen.has(String(r))).toBe(false);
    expect(seen).toEqual(new Set(['1000', '1001', '1006', '1007']));
  });

  it('defaults vlanId to 2..1001 and honours exclude', () => {
    const template = { params: { v: { kind: 'vlanId' as const, exclude: [2, 3] } } };
    for (let seed = 0; seed < 300; seed++) {
      const v = Number(generateParams(template, seed).v);
      expect(v).toBeGreaterThanOrEqual(4);
      expect(v).toBeLessThanOrEqual(1001);
    }
  });

  it('keeps params in a distinct group different', () => {
    const template = {
      params: {
        a: { kind: 'int' as const, min: 1, max: 2 },
        b: { kind: 'int' as const, min: 1, max: 2 },
      },
      paramConstraints: { distinct: [['a', 'b']] },
    };
    for (let seed = 0; seed < 100; seed++) {
      const v = generateParams(template, seed);
      expect(v.a).not.toBe(v.b);
    }
  });

  it('reports impossible params', () => {
    expect(() => generateParams({ params: { a: { kind: 'int', min: 5, max: 1 } } }, 1)).toThrow(
      /greater than max/,
    );
    expect(() =>
      generateParams(
        {
          params: { a: { kind: 'int', min: 1, max: 1 }, b: { kind: 'int', min: 1, max: 1 } },
          paramConstraints: { distinct: [['a', 'b']] },
        },
        1,
      ),
    ).toThrow(/distinct/);
    expect(() =>
      generateParams({ params: { d: { kind: 'derived', of: 'x', expr: 'mask' } } }, 1),
    ).toThrow(/ipv4Subnet/);
  });

  it('derives addresses from a subnet', () => {
    expect(derive('192.168.10.64/26', 'network')).toBe('192.168.10.64');
    expect(derive('192.168.10.64/26', 'firstHost')).toBe('192.168.10.65');
    expect(derive('192.168.10.64/26', 'lastHost')).toBe('192.168.10.126');
    expect(derive('192.168.10.64/26', 'broadcast')).toBe('192.168.10.127');
    expect(derive('192.168.10.64/26', 'mask')).toBe('255.255.255.192');
    expect(derive('192.168.10.64/26', 'wildcard')).toBe('0.0.0.63');
    expect(derive('192.168.10.64/26', 'prefix')).toBe('26');
  });

  it('generates aligned subnets inside the pool', () => {
    const template = {
      params: {
        net: { kind: 'ipv4Subnet' as const, prefix: 30, pool: '10.0.0.0/8' as const },
        gw: { kind: 'derived' as const, of: 'net', expr: 'firstHost' as const },
      },
    };
    for (let seed = 0; seed < 50; seed++) {
      const v = generateParams(template, seed);
      expect(v.net).toMatch(/^10\.\d+\.\d+\.\d+\/30$/);
      expect(Number(v.net!.split('/')[0]!.split('.')[3]) % 4).toBe(0);
      expect(v.gw).toBe(derive(v.net!, 'firstHost'));
    }
  });

  it('fills {name} placeholders but not {{1}} blanks or {a|b} patterns', () => {
    expect(placeholders('vlan {vid} {{1}} {a|b} {x}')).toEqual(['vid', 'x']);
    expect(fill('vlan {vid} {{1}} {unknown}', { vid: '10' })).toBe('vlan 10 {{1}} {unknown}');
  });

  it('substitutes every string except ids and param definitions', () => {
    const q = {
      id: 'vlans.{vid}.type.001',
      params: { vid: { kind: 'vlanId' as const } },
      stem: 'Create VLAN {vid}',
      answer: { lines: ['vlan {vid}'] },
    };
    const out = substitute(q, { vid: '7' });
    expect(out).toEqual({ ...q, stem: 'Create VLAN 7', answer: { lines: ['vlan 7'] } });
  });

  it('makes the same variant for the same attempt', () => {
    const q = {
      id: 'vlans.x.type.001',
      params: { vid: { kind: 'vlanId' as const } },
      stem: 'VLAN {vid}',
    };
    expect(makeVariant(q, 5)).toEqual(makeVariant(q, 5));
    expect(makeVariant(q, 5).seed).toBe(variantSeed(q.id, 5));
  });
});
