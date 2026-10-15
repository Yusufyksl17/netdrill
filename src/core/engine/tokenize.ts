/** A word of the input line with its position (for the `^` caret). */
export interface Token {
  text: string;
  start: number;
}

/** Split a line on whitespace, keeping each token's start offset in the line. */
export function tokenize(line: string): Token[] {
  const tokens: Token[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) tokens.push({ text: m[0], start: m.index });
  return tokens;
}

/**
 * Split raw input into command lines (spec §5.2): trim, collapse inner spaces, drop empty lines.
 */
export function splitLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/[ \t]+/g, ' '))
    .filter((l) => l !== '');
}
