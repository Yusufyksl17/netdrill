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
  'config-router-ospf': {
    promptSuffix: '(config-router)',
    promptChar: '#',
    name: 'router configuration mode (router ospf)',
    parent: 'global',
  },
  'config-router-rip': {
    promptSuffix: '(config-router)',
    promptChar: '#',
    name: 'router configuration mode (router rip)',
    parent: 'global',
  },
  'config-router-eigrp': {
    promptSuffix: '(config-router)',
    promptChar: '#',
    name: 'router configuration mode (router eigrp)',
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

/**
 * IOS shows `(config-router)` for every routing protocol, but each protocol has its own
 * commands (D-P7-01). `config-router` itself accepts the commands of all three; it is kept for
 * content that does not say which protocol it is in.
 */
export const ROUTER_MODES: IosMode[] = [
  'config-router',
  'config-router-ospf',
  'config-router-rip',
  'config-router-eigrp',
];

export function isRouterMode(mode: IosMode): boolean {
  return ROUTER_MODES.includes(mode);
}

/** A configuration sub-mode (anything below global configuration). */
export function isSubConfigMode(mode: IosMode): boolean {
  return isConfigMode(mode) && mode !== 'global';
}

/**
 * Lines that take a learner from a start mode to global configuration mode. Labs start in user
 * EXEC (`R1>`), as on the exam, so the learner types `enable` and `configure terminal` (Joseph,
 * D-P7-02). Shared so other screens can start in user EXEC the same way.
 */
export function linesToConfig(start: IosMode): string[] {
  if (start === 'user-exec') return ['enable', 'configure terminal'];
  if (start === 'priv-exec') return ['configure terminal'];
  return [];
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
