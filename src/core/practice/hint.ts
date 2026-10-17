/**
 * Fallback hint for a typed question that has none of its own (spec §3.4 "Show hint"): the
 * syntax of the commands it practises, taken from the atoms. A command without arguments would
 * give the answer away, so only its first word (or first letter) is shown.
 */
export function syntaxHint(atoms: readonly { syntax?: string }[]): string | undefined {
  const parts = atoms
    .map((a) => a.syntax?.trim())
    .filter((s): s is string => !!s)
    .map((s) => {
      if (/[<{]/.test(s)) return `\`${s}\``;
      const words = s.split(/\s+/);
      return words.length > 1 ? `\`${words[0]} …\`` : `\`${s[0]}…\``;
    });
  if (parts.length === 0) return undefined;
  return `Pattern: ${parts.join(', then ')}`;
}
