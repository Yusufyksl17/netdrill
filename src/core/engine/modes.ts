import type { CliState, IosMode } from './types';

interface ModeInfo {
  /** Text between the hostname and the prompt character, e.g. `(config-if)`. */
  promptSuffix: string;
  promptChar: '>' | '#';
  /** Human name used in feedback, e.g. "interface configuration mode". */
  name: string;
  /** Mode reached with `exit`. */
  parent?: IosMode;
}

/** IOS modes and prompts (spec App. E). */
export const MODES: Record<IosMode, ModeInfo> = {
  'user-exec': { promptSuffix: '', promptChar: '>', name: 'user EXEC mode' },
  'priv-exec': {
    promptSuffix: '',
    promptChar: '#',
    name: 'privileged EXEC mode',
    parent: 'user-exec',
  },
  global: {
    promptSuffix: '(config)',
    promptChar: '#',
    name: 'global configuration mode',
    parent: 'priv-exec',
  },
  'config-if': {
    promptSuffix: '(config-if)',
    promptChar: '#',
    name: 'interface configuration mode',
    parent: 'global',
  },
  'config-if-range': {
    promptSuffix: '(config-if-range)',
    promptChar: '#',
    name: 'interface range configuration mode',
    parent: 'global',
  },
  'config-subif': {
    promptSuffix: '(config-subif)',
    promptChar: '#',
    name: 'subinterface configuration mode',
    parent: 'global',
  },
  'config-line': {
    promptSuffix: '(config-line)',
    promptChar: '#',
    name: 'line configuration mode',
    parent: 'global',
  },
  'config-vlan': {
    promptSuffix: '(config-vlan)',
    promptChar: '#',
    name: 'VLAN configuration mode',
    parent: 'global',
  },
  'config-router': {
    promptSuffix: '(config-router)',
    promptChar: '#',
    name: 'router configuration mode',
    parent: 'global',
  },
  'dhcp-config': {
    promptSuffix: '(dhcp-config)',
    promptChar: '#',
    name: 'DHCP pool configuration mode',
    parent: 'global',
  },
  'config-std-nacl': {
    promptSuffix: '(config-std-nacl)',
    promptChar: '#',
    name: 'standard named ACL mode',
    parent: 'global',
  },
  'config-ext-nacl': {
    promptSuffix: '(config-ext-nacl)',
    promptChar: '#',
    name: 'extended named ACL mode',
    parent: 'global',
  },
};

export const ALL_MODES = Object.keys(MODES) as IosMode[];

export function isConfigMode(mode: IosMode): boolean {
  return mode !== 'user-exec' && mode !== 'priv-exec';
}

/** A configuration sub-mode (anything below global configuration). */
export function isSubConfigMode(mode: IosMode): boolean {
  return isConfigMode(mode) && mode !== 'global';
}

export function prompt(state: CliState): string {
  const info = MODES[state.mode];
  return `${state.hostname}${info.promptSuffix}${info.promptChar}`;
}

/** Matches a prompt pasted in front of a command, e.g. `SW1(config-if)# ` (spec §5.2). */
const PASTED_PROMPT = /^[A-Za-z][\w.-]*(\([a-z-]+\))?[#>]\s*/;

export function stripPrompt(line: string): string {
  return line.replace(PASTED_PROMPT, '');
}
