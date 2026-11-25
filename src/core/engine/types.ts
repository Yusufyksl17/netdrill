/**
 * Shared engine types (spec §4.3, §5). Pure TypeScript: no React, no browser APIs.
 */

export type IosMode =
  | 'user-exec'
  | 'priv-exec'
  | 'global'
  | 'config-if'
  | 'config-if-range'
  | 'config-subif'
  | 'config-line'
  | 'config-vlan'
  | 'config-router'
  | 'config-router-ospf'
  | 'config-router-rip'
  | 'config-router-eigrp'
  | 'dhcp-config'
  | 'config-std-nacl'
  | 'config-ext-nacl';

export type DeviceModel = 'c2960' | 'c3560' | 'c3650' | 'isr2911' | 'isr4321' | 'host';

/** Argument types of the pattern DSL (spec §5.3). */
export type ArgType =
  | 'number'
  | 'vlan-id'
  | 'vlan-list'
  | 'as-number'
  | 'process-id'
  | 'area'
  | 'interface'
  | 'interface-range'
  | 'subinterface'
  | 'ipv4'
  | 'mask'
  | 'wildcard'
  | 'ipv4-prefix'
  | 'ipv6'
  | 'ipv6-prefix'
  | 'mac'
  | 'word'
  | 'line'
  | 'password';

/** One command form as written in a grammar pack (spec §5.3). */
export interface CommandSignature {
  pattern: string;
  enters?: IosMode;
  negatable?: boolean;
  atom?: string;
  models?: DeviceModel[];
  /**
   * Pattern accepted after `no`, when it differs from `pattern` (IOS usually lets the value go:
   * `no description`, `no switchport access vlan`). Only used when `negatable` is set.
   */
  noPattern?: string;
  /** Canonical form to report instead of the typed keywords (e.g. `write` → `write memory`). */
  aliasOf?: string;
  /** Named device rule run after a successful parse (see `transition` in normalize.ts). */
  rule?: 'trunk-encapsulation-required' | 'subif-encapsulation-required' | 'stp-priority-step';
}

export interface GrammarPack {
  id: string;
  modes: Partial<Record<IosMode, CommandSignature[]>>;
  siblings?: Partial<Record<IosMode, string[]>>;
}

/** Error classes reported to the learner (spec §5.2). */
export type ErrorClass =
  | 'syntax'
  | 'ambiguous'
  | 'incomplete'
  | 'wrong-mode'
  | 'wrong-value'
  | 'missing-part'
  | 'missing-filter'
  | 'extra-part'
  | 'missing-line'
  | 'missing-command'
  | 'extra-line'
  | 'wrong-order'
  | 'wrong-command'
  | 'not-supported';

/** Where the learner is "standing" in the CLI. */
export interface CliState {
  hostname: string;
  mode: IosMode;
  /** Current sub-mode object: interface name, VLAN id, routing process… */
  context?: string;
}

/** Answer definition of a `type-command` question (spec §4.4). */
export interface CommandAnswer {
  lines: string[];
  order: 'strict' | 'any' | 'mode-aware';
  alternatives?: string[][];
  allowExtra?: 'none' | 'navigation';
  nameCase?: 'sensitive' | 'insensitive';
}

export interface GradeResult {
  outcome: 'correct' | 'partial' | 'incorrect';
  errorClass?: ErrorClass;
  normalizedInput: string[];
  expected: string[];
  diff?: { line: number; tokenIndex: number; expected?: string; got?: string }[];
  iosMessage?: { line: number; text: string; caretColumn?: number };
  misconceptionIds?: string[];
  assisted: boolean;
  /**
   * A correct answer with lines IOS rejected and the learner then typed right (D-QA-09):
   * `path` when they were all on the way to the answer's mode (a typo like `em`), `answer`
   * when one was in that mode, a retry of the command itself. `iosMessage` names the first.
   */
  recovered?: 'path' | 'answer';
}
