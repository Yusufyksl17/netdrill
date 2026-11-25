import type { ErrorClass } from './types';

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
