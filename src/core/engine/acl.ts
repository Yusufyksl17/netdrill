import type { LinePart, ParsedLine } from './resolve';

/**
 * Equivalent ways to write one ACL entry (D-QA-16). IOS stores them the same, so the matcher
 * compares the canonical form:
 * - `X 0.0.0.0` is `host X`;
 * - `0.0.0.0 255.255.255.255` is `any`;
 * - a bare `X` (standard ACLs only) is `host X`;
 * - a port name after `eq` is its number (`www` is 80).
 *
 * In an extended ACL a bare address is not valid IOS; the parser already rejects it, so a bare
 * address here is always the source of a standard ACL. Which protocol a port name belongs to is
 * also checked by the parser (`tcp … eq tftp` is invalid), so one table serves TCP and UDP.
 * Source and destination keep their places: only each address slot is rewritten.
 */

/** IOS port keywords the grammar accepts, with their numbers. */
export const ACL_PORT_NUMBERS: Readonly<Record<string, number>> = {
  'ftp-data': 20,
  ftp: 21,
  telnet: 23,
  smtp: 25,
  domain: 53,
  bootps: 67,
  bootpc: 68,
  tftp: 69,
  www: 80,
  pop3: 110,
  ntp: 123,
  snmp: 161,
};

const ACTIONS = new Set(['permit', 'deny']);
const kw = (text: string): LinePart => ({ text, kind: 'kw' });

function isAclEntry(parsed: ParsedLine): boolean {
  const atom = parsed.signature.signature.atom;
  return (
    (atom === 'acl.standard-numbered' ||
      atom === 'acl.extended-numbered' ||
      atom === 'acl.named-entry') &&
    parsed.parts.some((p) => p.kind === 'kw' && ACTIONS.has(p.text))
  );
}

/** The canonical parts of an ACL entry; any other line is returned unchanged. */
export function canonicalAclParts(parsed: ParsedLine): LinePart[] {
  const parts = parsed.parts;
  if (!isAclEntry(parsed)) return parts;
  const out: LinePart[] = [];
  let i = 0;
  // Everything up to and including permit/deny stays (`no`, number, sequence number).
  while (i < parts.length) {
    const p = parts[i++]!;
    out.push(p);
    if (p.kind === 'kw' && ACTIONS.has(p.text)) break;
  }
  while (i < parts.length) {
    const p = parts[i]!;
    const next = parts[i + 1];
    if (p.type === 'ipv4') {
      if (next?.type === 'wildcard') {
        if (next.text === '0.0.0.0') out.push(kw('host'), p);
        else if (p.text === '0.0.0.0' && next.text === '255.255.255.255') out.push(kw('any'));
        else out.push(p, next);
        i += 2;
      } else {
        // `host X` keeps its keyword; a bare `X` in a standard ACL means the same.
        if (out.at(-1)?.text !== 'host') out.push(kw('host'));
        out.push(p);
        i += 1;
      }
      continue;
    }
    if (p.kind === 'kw' && out.at(-1)?.text === 'eq' && p.text in ACL_PORT_NUMBERS) {
      out.push({ text: String(ACL_PORT_NUMBERS[p.text]), kind: 'arg', type: 'number' });
    } else {
      out.push(p);
    }
    i += 1;
  }
  return out;
}
