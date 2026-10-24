import { isIosContext, pathLines } from './grade';
import type { CommandAtom, Question } from './schema';

/**
 * Prerequisites of a question: commands the learner must type to reach the answer's mode
 * (`router ospf 1` before `network …`, D-CMD-01) that are not what the question practises.
 * A session teaches these first (D-QA-08).
 */

/** Words of a syntax before its first argument: `router ospf <process-id>` → router, ospf. */
function literalWords(syntax: string): string[] {
  const words: string[] = [];
  for (const w of syntax.trim().toLowerCase().split(/\s+/)) {
    if (/[<[{(|]/.test(w)) break;
    words.push(w);
  }
  return words;
}

/** The atom a typed line uses: the longest syntax whose fixed words the line abbreviates. */
export function lineAtom(
  line: string,
  atoms: readonly CommandAtom[],
  topicId?: string,
): CommandAtom | undefined {
  const typed = line.trim().toLowerCase().split(/\s+/);
  let best: { atom: CommandAtom; size: number } | undefined;
  for (const atom of atoms) {
    if (atom.syntax === undefined) continue;
    const fixed = literalWords(atom.syntax);
    if (fixed.length === 0 || fixed.length > typed.length) continue;
    if (!fixed.every((w, i) => w.startsWith(typed[i]!))) continue;
    const size = fixed.length * 2 + (atom.topicId === topicId ? 1 : 0);
    if (!best || size > best.size) best = { atom, size };
  }
  return best?.atom;
}

/**
 * Atom ids of its own topic a typing question needs on the way to its answer, in the order they
 * are typed. Commands of earlier topics (`enable`, `interface …` in OSPF) are left out: the topic
 * order teaches them, and a Learn card for each would bury a beginner's first question.
 */
export function pathAtoms(question: Question, atoms: readonly CommandAtom[]): string[] {
  if (question.type !== 'type-command' || !question.context || !isIosContext(question.context)) {
    return [];
  }
  const out: string[] = [];
  for (const line of pathLines(question.context)) {
    const atom = lineAtom(line, atoms, question.topicId);
    if (!atom || atom.topicId !== question.topicId) continue;
    if (!question.atoms.includes(atom.id) && !out.includes(atom.id)) out.push(atom.id);
  }
  return out;
}
