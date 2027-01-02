import { canonicalAclParts } from './acl';
import type { LinePart, ParsedLine } from './resolve';

/**
 * Other spellings IOS stores as the same line (D-QA-19), made one before the matcher compares:
 * - a syslog level number is its name (`logging trap 4` is `logging trap warnings`);
 * - `ip domain name` and `ip domain lookup` are `ip domain-name` and `ip domain-lookup`.
 * ACL entries have their own rules (D-QA-16).
 */

/** Syslog level names by number (0-7). */
const SYSLOG_LEVELS = [
  'emergencies',
  'alerts',
  'critical',
  'errors',
  'warnings',
  'notifications',
  'informational',
  'debugging',
];

export function canonicalParts(parsed: ParsedLine): LinePart[] {
  const parts = parsed.parts;
  const at = parts[0]?.text === 'no' ? 1 : 0;
  const [first, second, third] = parts.slice(at, at + 3);
  if (first?.text === 'logging' && ['trap', 'console', 'monitor'].includes(second?.text ?? '')) {
    const name = third?.kind === 'arg' ? SYSLOG_LEVELS[Number(third.text)] : undefined;
    return name ? [...parts.slice(0, at + 2), { text: name, kind: 'kw' }] : parts;
  }
  if (first?.text === 'ip' && second?.text === 'domain' && third) {
    const joined: LinePart = { text: `domain-${third.text}`, kind: 'kw' };
    return [...parts.slice(0, at + 1), joined, ...parts.slice(at + 3)];
  }
  return canonicalAclParts(parsed);
}
