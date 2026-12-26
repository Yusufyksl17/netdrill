import type { SubnetLevel } from '@/core/drills/subnet';
import { getSetting, setSetting } from './db';

/**
 * Drill storage (D-P9-02, D-P9-03): kept in the device's key-value table, not in the attempt
 * log, so the drills never mix with question statistics or sync. Never throws.
 */

/** Old port-card answers (D-P9-03); nothing writes them since D-P9-14, Erase still clears them. */
const PORT_REVIEWS = 'drill.ports.reviews';
const SUBNET_BEST = 'drill.subnet.best';

/** Erased with the rest of the progress on this device. */
export const DRILL_KEYS = [PORT_REVIEWS, SUBNET_BEST];

export function loadSubnetBest(): Promise<Partial<Record<SubnetLevel, number>>> {
  return getSetting<Partial<Record<SubnetLevel, number>>>(SUBNET_BEST, {});
}

/** Keeps the best score per level; returns true when this one is a new best. */
export async function saveSubnetScore(level: SubnetLevel, score: number): Promise<boolean> {
  const best = await loadSubnetBest();
  if ((best[level] ?? -1) >= score) return false;
  await setSetting(SUBNET_BEST, { ...best, [level]: score });
  return true;
}
