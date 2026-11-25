/**
 * Where the interface labels of a topology go. Each label sits near its end of the link, a little
 * to the side of the line. When links fan out from one device (a switch with three PCs), labels at
 * the same distance overlap each other or the device name; a label that would overlap is moved
 * further along its link until it is clear (design review #3, phone labs).
 */

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LabelEnd {
  /** The device this label belongs to, and the device at the other end of the link. */
  from: Point;
  to: Point;
  text: string;
  /** Which side of the line (pixels, signed). */
  side: number;
}

/** Approximate size of an 11 px label with its halo. */
export function labelBox(p: Point, text: string): Box {
  const w = text.length * 6.6 + 6;
  const h = 15;
  return { x: p.x - w / 2, y: p.y - h / 2, w, h };
}

function overlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Point `t` of the way from a to b, moved `off` pixels to the side. */
export function along(a: Point, b: Point, t: number, off = 0): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: a.x + dx * t + (-dy / len) * off, y: a.y + dy * t + (dx / len) * off };
}

/**
 * Places every label, avoiding the given obstacles (device icons and names) and the labels
 * already placed. Tries 46 px from the device first, then further out in 12 px steps, never past
 * 45 % of the link. If nothing is clear, the spot with the fewest overlaps wins.
 */
export function placeLabels(ends: LabelEnd[], obstacles: Box[]): Point[] {
  const placed: Box[] = [];
  return ends.map((end) => {
    const len = Math.hypot(end.to.x - end.from.x, end.to.y - end.from.y) || 1;
    const max = Math.max(46, len * 0.45);
    let best: { p: Point; hits: number } | undefined;
    for (let d = Math.min(46, len * 0.3); d <= max; d += 12) {
      for (const side of [end.side, -end.side]) {
        const p = along(end.from, end.to, d / len, side);
        const box = labelBox(p, end.text);
        const hits = [...obstacles, ...placed].filter((o) => overlap(box, o)).length;
        if (!best || hits < best.hits) best = { p, hits };
        if (hits === 0) break;
      }
      if (best!.hits === 0) break;
    }
    placed.push(labelBox(best!.p, end.text));
    return best!.p;
  });
}
