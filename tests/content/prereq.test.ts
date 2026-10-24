// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { lineAtom } from '@/core/content';
import { practiceContent } from '@/data/practice';

describe('prerequisites of typing questions (D-QA-08)', () => {
  const content = practiceContent();
  const atoms = [...content.atoms.values()];

  it('finds the command a typed line uses', () => {
    expect(lineAtom('router ospf 1', atoms)?.id).toBe('ospf.router-ospf');
    expect(lineAtom('conf t', atoms)?.id).toBe('cli-basics.configure-terminal');
    expect(lineAtom('interface range f0/1 - 2', atoms)?.id).toBe('interfaces-ipv4.range');
    expect(lineAtom('frobnicate', atoms)).toBeUndefined();
  });

  it('lists the way into router mode, not the practised command', () => {
    expect(content.prereqs.get('ospf.network.type.001')).toEqual(['ospf.router-ospf']);
    // `enable` and `configure terminal` belong to CLI basics, an earlier topic.
    expect(content.prereqs.get('ospf.router-ospf.type.001')).toEqual([]);
    expect(content.prereqs.get('cli-basics.interface.type.001')).toEqual([
      'cli-basics.enable',
      'cli-basics.configure-terminal',
    ]);
    expect(content.prereqs.get('ospf.network.mcq.001')).toEqual([]);
  });
});
