import { describe, expect, it } from 'vitest';
import { keyKindOf, packFiles, SOUND_PACKS, volumeGain } from '@/app/keySound';

describe('keyboard sound', () => {
  it('every pack has round-robin key takes', () => {
    for (const pack of SOUND_PACKS) {
      expect(packFiles(pack).downs.length).toBeGreaterThanOrEqual(8);
    }
    expect(packFiles('deep').enter).toBeDefined();
    expect(packFiles('office').enter).toBeUndefined();
  });

  it('maps keys to sounds', () => {
    expect(keyKindOf(' ')).toBe('space');
    expect(keyKindOf('Enter')).toBe('enter');
    expect(keyKindOf('Backspace')).toBe('backspace');
    expect(keyKindOf('a')).toBe('key');
  });

  it('keeps low volumes quiet', () => {
    expect(volumeGain(0)).toBe(0);
    expect(volumeGain(0.1)).toBeCloseTo(0.01);
    expect(volumeGain(1)).toBe(1);
    expect(volumeGain(2)).toBe(1);
  });
});
