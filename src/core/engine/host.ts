/**
 * Grading for host shell commands (Windows, macOS, Linux; spec A.28). There is no grammar for
 * these: the answer is compared word by word after spacing is normalised. Windows commands are
 * case-insensitive; macOS and Linux are case-sensitive, as their shells are. No abbreviations.
 */
import type { CommandAnswer, GradeResult } from './types';

export type HostShell = 'host-windows' | 'host-macos' | 'host-linux';

export interface HostGradeInput {
  input: string;
  shell: HostShell;
  answer: CommandAnswer;
  assisted?: boolean;
}

function normalize(line: string, shell: HostShell): string {
  const words = line.trim().split(/\s+/).join(' ');
  return shell === 'host-windows' ? words.toLowerCase() : words;
}

function lines(text: string, shell: HostShell): string[] {
  return text
    .split('\n')
    .map((l) => normalize(l, shell))
    .filter((l) => l !== '');
}

/** Same lines, in order (strict) or as a multiset (any). */
function sameLines(got: string[], want: string[], anyOrder: boolean): boolean {
  if (got.length !== want.length) return false;
  if (!anyOrder) return got.every((l, i) => l === want[i]);
  const a = [...got].sort();
  const b = [...want].sort();
  return a.every((l, i) => l === b[i]);
}

export function gradeHost({ input, shell, answer, assisted = false }: HostGradeInput): GradeResult {
  const got = lines(input, shell);
  const alternatives = [answer.lines, ...(answer.alternatives ?? [])].map((alt) =>
    alt.map((l) => normalize(l, shell)),
  );
  const expected = alternatives[0]!;
  const base = { normalizedInput: got, expected, assisted };

  if (alternatives.some((alt) => sameLines(got, alt, answer.order !== 'strict'))) {
    return { outcome: 'correct', ...base };
  }
  // Right lines in the wrong order.
  if (alternatives.some((alt) => sameLines(got, alt, true))) {
    return { outcome: 'partial', errorClass: 'wrong-order', ...base };
  }
  if (got.length < expected.length && got.every((l, i) => l === expected[i])) {
    return { outcome: 'incorrect', errorClass: 'missing-line', ...base };
  }
  if (got.length > expected.length && expected.every((l, i) => l === got[i])) {
    return { outcome: 'incorrect', errorClass: 'extra-line', ...base };
  }

  // First line that differs, and the first word that differs in it.
  const line = expected.findIndex((l, i) => l !== got[i]);
  const want = (expected[line] ?? '').split(' ');
  const have = (got[line] ?? '').split(' ');
  const tokenIndex = want.findIndex((w, i) => w !== have[i]);
  const at = tokenIndex < 0 ? want.length : tokenIndex;
  // A different first word gets no class: the generic texts speak of valid IOS commands, and
  // there is no grammar to tell a real host command from a typo. The answer is shown anyway.
  const errorClass =
    at === 0
      ? undefined
      : at >= want.length
        ? 'extra-part'
        : at >= have.length
          ? 'missing-part'
          : 'wrong-value';
  return {
    outcome: 'incorrect',
    errorClass,
    diff: [{ line, tokenIndex: at, expected: want[at], got: have[at] }],
    ...base,
  };
}
