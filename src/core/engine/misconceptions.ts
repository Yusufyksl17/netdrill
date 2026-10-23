import { isConfigMode, isRouterMode, ROUTER_MODES } from './modes';
import type { SessionLine, SessionOptions } from './normalize';
import { resolveLine, type ParsedLine } from './resolve';
import { ipv4ToNumber, isContiguousMask, isContiguousWildcard } from './values';

/**
 * Misconception detectors (spec App. D). They only name the misconception; the learner-facing
 * text lives in `content/misconceptions.json`.
 */

/** Every misconception id the engine can report (line detectors and the matcher). */
export const DETECTED_MISCONCEPTIONS = [
  'M-WRONG-MODE',
  'M-SHOW-IN-CONFIG',
  'M-TRUNK-ENCAP-AUTO',
  'M-SUBIF-IP-BEFORE-ENCAP',
  'M-ALLOWED-SPACES',
  'M-ENCAP-NOT-SUPPORTED',
  'M-MASK-AS-WILDCARD',
  'M-ALLOWED-OVERWRITE',
  'M-WRONG-ROUTER-PROTOCOL',
] as const;

type LineInput = Omit<SessionLine, 'misconceptionIds'>;

/** Line-level detectors: they look at one parsed (or failed) line. */
export function detectLineMisconceptions(line: LineInput, opts: SessionOptions): string[] {
  const ids: string[] = [];
  const { error, parsed } = line;
  const mode = line.before.mode;

  if (error?.errorClass === 'wrong-mode') {
    ids.push('M-WRONG-MODE');
    if (
      error.correctMode === 'priv-exec' &&
      isConfigMode(mode) &&
      parsed?.parts[0]?.text === 'show'
    ) {
      ids.push('M-SHOW-IN-CONFIG');
    }
  }

  if (error?.message.startsWith('Command rejected: An interface whose trunk encapsulation')) {
    ids.push('M-TRUNK-ENCAP-AUTO');
  }
  if (error?.message.startsWith('% Configuring IP routing on a LAN subinterface')) {
    ids.push('M-SUBIF-IP-BEFORE-ENCAP');
  }

  if (error && error.errorClass !== 'wrong-mode') {
    // Space after a comma in a VLAN list: the same line without those spaces would be valid.
    if (/\d,\s+\d/.test(line.text)) {
      const fixed = line.text.replace(/,\s+/g, ',');
      if (resolveLine(fixed, { grammar: opts.grammar, model: opts.model, mode }).ok) {
        ids.push('M-ALLOWED-SPACES');
      }
    }
    // Another routing protocol's command, e.g. an OSPF `network … area 0` under `router rip`.
    if (isRouterMode(mode) && mode !== 'config-router') {
      const elsewhere = ROUTER_MODES.some(
        (m) =>
          m !== mode &&
          m !== 'config-router' &&
          resolveLine(line.text, { grammar: opts.grammar, model: opts.model, mode: m }).ok,
      );
      if (elsewhere) ids.push('M-WRONG-ROUTER-PROTOCOL');
    }
    // A command that exists, just not on this device model: 802.1Q-only switches.
    if (opts.model === 'c2960' || opts.model === 'c3650') {
      const anyModel = resolveLine(line.text, { grammar: opts.grammar, mode });
      if (anyModel.ok && anyModel.signature.signature.models) {
        if (anyModel.signature.signature.atom === 'trunking.encapsulation') {
          ids.push('M-ENCAP-NOT-SUPPORTED');
        }
      }
    }
  }

  if (parsed && !error) ids.push(...detectParsed(parsed));
  return ids;
}

function detectParsed(parsed: ParsedLine): string[] {
  const ids: string[] = [];
  const parts = parsed.inner?.parts ?? parsed.parts;
  for (const p of parts) {
    if (p.type !== 'wildcard') continue;
    const n = ipv4ToNumber(p.text);
    // A subnet mask typed where a wildcard is expected, e.g. 255.255.255.252 instead of 0.0.0.3.
    if (n !== undefined && isContiguousMask(n) && !isContiguousWildcard(n)) {
      ids.push('M-MASK-AS-WILDCARD');
    }
  }
  return ids;
}
