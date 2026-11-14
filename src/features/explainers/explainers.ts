/**
 * Step-by-step explainers (Phase 9, D-P9-01). An explainer is a short animated story about one
 * protocol mechanism: each step changes the scene a little and says what happened in a few
 * plain sentences, with one rule to remember. Each explainer kind has its own scene picture.
 *
 * Kept as code, not content JSON: a content format would be a schema change (spec §10).
 */

import { DR_BDR, type DrBdrScene } from './drBdr';
import { OSPF_NEIGHBOR, type NeighborScene } from './neighbor';
import { STP_ROOT, type StpScene } from './stp';

/** Moving packets, named in words under the picture. */
export interface PacketLike {
  label: string;
  /** Second half of the animation cycle (a reply or a forward after the first packet). */
  late?: boolean;
}

export interface Check<S> {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
  /** The picture once the answer is checked. */
  reveal?: (scene: S) => S;
}

export interface Step<S> {
  title: string;
  /** A few short, plain sentences; `code` spans allowed. */
  text: string;
  /** The one thing to remember from this step, shown in a highlighted box. */
  rule?: string;
  scene: S;
  /** A config line shown in a terminal box, prompt and command. */
  command?: { prompt: string; line: string };
  check?: Check<S>;
}

interface Base {
  id: string;
  topicId: string;
  title: string;
  summary: string;
}

export type Explainer =
  | (Base & { kind: 'dr-bdr'; steps: Step<DrBdrScene>[] })
  | (Base & { kind: 'stp'; steps: Step<StpScene>[] })
  | (Base & { kind: 'neighbor'; steps: Step<NeighborScene>[] });

export type AnyStep = Explainer['steps'][number];

export const EXPLAINERS: Explainer[] = [DR_BDR, OSPF_NEIGHBOR, STP_ROOT];

export function explainersForTopic(topicId: string): Explainer[] {
  return EXPLAINERS.filter((e) => e.topicId === topicId);
}

export function findExplainer(id: string): Explainer | undefined {
  return EXPLAINERS.find((e) => e.id === id);
}
