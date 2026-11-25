import { describe, expect, it } from 'vitest';
import { labelBox, placeLabels, type Box } from '@/features/topology/labels';

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('topology interface labels (design review #3)', () => {
  it('keeps labels of links that fan out from one switch apart', () => {
    // SW1 above three PCs, as in the VLAN labs on a phone.
    const sw = { x: 200, y: 60 };
    const pcs = [
      { x: 90, y: 260 },
      { x: 200, y: 260 },
      { x: 310, y: 260 },
    ];
    const ends = pcs.map((pc, i) => ({ from: sw, to: pc, text: `F0/${i + 1}`, side: -11 }));
    const name: Box = { x: 185, y: 90, w: 30, h: 17 };
    const spots = placeLabels(ends, [name]);
    const boxes = spots.map((p, i) => labelBox(p, ends[i]!.text));
    for (let i = 0; i < boxes.length; i++) {
      expect(overlap(boxes[i]!, name)).toBe(false);
      for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i]!, boxes[j]!)).toBe(false);
    }
  });
});
