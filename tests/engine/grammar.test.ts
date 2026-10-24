import { describe, expect, it } from 'vitest';
import {
  ALL_MODES,
  compileGrammar,
  compilePattern,
  defaultGrammar,
  isConfigMode,
  resolveLine,
  validatePack,
  type ArgType,
} from '@/core/engine';
import type { Path } from '@/core/engine/grammar';

describe('pattern DSL (spec §5.3)', () => {
  it('reads number ranges', () => {
    expect(compilePattern('ip ospf priority <number:0-255>')[0]!.at(-1)).toEqual({
      kind: 'arg',
      type: 'number',
      min: 0,
      max: 255,
    });
    expect(() => compilePattern('name <word:1-5>')).toThrow(/Bad range/);
  });

  it('checks noPattern and rule fields', () => {
    const pack = (sig: object) => ({ id: 'x', modes: { 'config-if': [sig] } });
    expect(() => validatePack(pack({ pattern: 'a <word>', noPattern: 'a' }))).toThrow(/negatable/);
    expect(() => validatePack(pack({ pattern: 'a', rule: 'nope' }))).toThrow(/unknown rule/);
    expect(
      validatePack(pack({ pattern: 'a <word>', negatable: true, noPattern: 'a [<word>]' })).id,
    ).toBe('x');
  });

  const words = (p: string) =>
    compilePattern(p).map((path) =>
      path.map((e) => (e.kind === 'kw' ? e.word : `<${e.type}>`) + (e.repeat ? '+' : '')).join(' '),
    );

  it('expands choices, optionals and repeatables', () => {
    expect(words('switchport mode {access|trunk}')).toEqual([
      'switchport mode access',
      'switchport mode trunk',
    ]);
    expect(words('show vlan [brief]')).toEqual(['show vlan', 'show vlan brief']);
    expect(words('a {b c|d} [e]')).toEqual(['a b c', 'a b c e', 'a d', 'a d e']);
    expect(words('x <word> …+')).toEqual(['x <word>+']);
  });

  it('rejects malformed patterns', () => {
    expect(() => compilePattern('a {b|c')).toThrow(/Missing "}"/);
    expect(() => compilePattern('a <nope>')).toThrow(/Unknown argument type/);
    expect(() => compilePattern('')).toThrow();
  });

  it('validates packs with clear errors', () => {
    expect(() => validatePack({ id: 'x', modes: { 'bad-mode': [] } })).toThrow(/unknown mode/);
    expect(() =>
      validatePack({ id: 'x', modes: { global: [{ pattern: 'a', models: ['x'] }] } }),
    ).toThrow(/bad models/);
    expect(() => compileGrammar([{ id: 'x', modes: { global: [{ pattern: '{' }] } }])).toThrow(
      /Grammar pack "x"/,
    );
  });
});

/** A sample value for each argument type, used to type every grammar path once. */
const SAMPLE: Record<ArgType, string> = {
  number: '10',
  'vlan-id': '10',
  'vlan-list': '10,20',
  'as-number': '100',
  'process-id': '1',
  area: '0',
  interface: 'GigabitEthernet0/1',
  'interface-range': 'FastEthernet0/1 - 2',
  subinterface: 'GigabitEthernet0/0.10',
  ipv4: '10.0.0.1',
  mask: '255.255.255.0',
  wildcard: '0.0.0.255',
  'ipv4-prefix': '10.0.0.0/24',
  ipv6: '2001:db8::1',
  'ipv6-prefix': '2001:db8::/64',
  mac: '0011.2233.4455',
  word: 'NAME',
  line: 'show version',
  password: 'Secret1',
};

describe('every grammar pattern parses (spec §8.10)', () => {
  const grammar = defaultGrammar();
  // A number outside the sample's range (e.g. a year, a key size) uses the range's minimum.
  const sample = (e: Path[number]) => {
    if (e.kind === 'kw') return e.word;
    if (e.type === 'number' && e.min !== undefined && (e.min > 10 || (e.max ?? 10) < 10)) {
      return String(e.min);
    }
    return SAMPLE[e.type];
  };
  const typed = (path: Path) => path.map(sample).join(' ');
  const cases = ALL_MODES.flatMap((mode) =>
    grammar[mode].signatures.flatMap((sig) => {
      const model = sig.signature.models?.[0];
      const plain = sig.paths.map((path) => ({ mode, model, text: typed(path) }));
      // Negated forms (`noPattern`, or the pattern itself) are typed after `no`.
      const negated =
        sig.signature.negatable && isConfigMode(mode)
          ? (sig.noPaths ?? sig.paths).map((path) => ({ mode, model, text: `no ${typed(path)}` }))
          : [];
      return [...plain, ...negated];
    }),
  );

  it('has paths to test', () => expect(cases.length).toBeGreaterThan(100));

  it.each(cases)('$mode: $text', ({ mode, model, text }) => {
    const r = resolveLine(text, { grammar, mode, model });
    expect(r.ok, r.ok ? '' : r.message).toBe(true);
  });
});
