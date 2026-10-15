import {
  defaultGrammar,
  runSession,
  type CliState,
  type DeviceModel,
  type IosMode,
} from '@/core/engine';

const PROMPT_HOST: Record<string, string> = { router: 'R1', switch: 'SW1' };

/** Run input from a mode and return the session. */
export function run(input: string, mode: IosMode, model?: DeviceModel, context?: string) {
  const hostname = model?.startsWith('isr') ? PROMPT_HOST.router! : PROMPT_HOST.switch!;
  const start: CliState = { hostname, mode, context };
  return runSession(input, start, { grammar: defaultGrammar(), model });
}

/** Run one line and return its result. */
export function line(input: string, mode: IosMode, model?: DeviceModel) {
  const session = run(input, mode, model);
  return { ...session.lines[0]!, final: session.final };
}
