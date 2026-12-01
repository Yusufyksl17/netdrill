import type { ErrorClass, GradeResult } from './types';

/** Fixed, friendly feedback per error class (spec §5.5). */
export const ERROR_FEEDBACK: Record<ErrorClass, string> = {
  syntax: 'IOS does not accept this command. Check the keywords and their order.',
  ambiguous: 'The abbreviation matches more than one keyword. Type a few more letters.',
  incomplete: 'The command is missing a keyword or value at the end.',
  'wrong-mode': 'The command is right, but it belongs to a different mode.',
  'wrong-value': 'The command is right, but a value (VLAN, address, interface…) is different.',
  'missing-part': 'The start is right, but the command needs more at the end.',
  'missing-filter':
    'The command is right, but the task asks for only some lines: add an output filter after `|`.',
  'extra-part':
    'The command is right, but it has an extra part at the end that the task does not ask for.',
  'missing-line': 'Part of the configuration is missing.',
  'missing-command': 'The command the task asks for is missing.',
  'extra-line': 'There is a command that the task does not need.',
  'wrong-order': 'The commands are right, but the order matters here.',
  'wrong-command': 'This is a valid command, but not the one the task asks for.',
  'not-supported': 'NetDrill does not simulate this command yet.',
};

type Diff = NonNullable<GradeResult['diff']>;

/** Characters that look alike in many fonts, with how to name them to the learner. */
const LOOKALIKES: Record<string, string> = {
  O: 'the letter O',
  o: 'the letter o',
  '0': 'the number 0',
  l: 'the letter l',
  I: 'the letter I',
  '1': 'the number 1',
};
const SAME_LOOK = [
  ['O', '0'],
  ['o', '0'],
  ['l', '1'],
  ['I', '1'],
];

/** "the letter O, not the number 0" when two values differ only in look-alike characters. */
function lookalikeNote(got: string, expected: string): string | undefined {
  if (got.length !== expected.length) return undefined;
  const pairs: [string, string][] = [];
  for (let i = 0; i < got.length; i++) {
    const g = got[i]!;
    const e = expected[i]!;
    if (g === e) continue;
    if (!SAME_LOOK.some(([a, b]) => (g === a && e === b) || (g === b && e === a))) return undefined;
    if (!pairs.some(([pg, pe]) => pg === g && pe === e)) pairs.push([g, e]);
  }
  if (pairs.length === 0) return undefined;
  return pairs.map(([g, e]) => `${LOOKALIKES[g]}, not ${LOOKALIKES[e]}`).join('; ');
}

/**
 * Sentences that point at the value that differs, e.g. "You typed `LAN1O`, the answer has
 * `LAN10`: the letter O, not the number 0." Without them a wrong value can look identical to
 * the answer (Joseph, 2026-11-28).
 */
export function valueDiffLines(diff: Diff | undefined): string[] {
  const out: string[] = [];
  for (const d of diff ?? []) {
    if (d.got === undefined || d.expected === undefined || d.got === d.expected) continue;
    const note = lookalikeNote(d.got, d.expected);
    const line = `You typed \`${d.got}\`, the answer has \`${d.expected}\`${note ? `: ${note}.` : '.'}`;
    if (!out.includes(line)) out.push(line);
  }
  return out;
}
