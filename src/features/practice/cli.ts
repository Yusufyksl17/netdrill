import { commandStart, isIosContext, startState, type CliContext } from '@/core/content';
import { defaultGrammar, prompt, runSession, type CliState, type DeviceModel } from '@/core/engine';

/**
 * The prompt in front of each line, as IOS would show it after the lines before it ran.
 * `prompts[lines.length]` is the prompt for the next line. Lines that fail leave the prompt as
 * it was; no error is shown (answers are only graded on Check).
 */
export function promptsFor(
  lines: string[],
  context: CliContext | undefined,
  from?: CliState,
): string[] {
  if (!context) return lines.map(() => '').concat('');
  if (!isIosContext(context)) return lines.map(() => context.prompt).concat(context.prompt);
  const start = from ?? startState(context);
  if (lines.length === 0) return [prompt(start)];
  const session = runSession(lines.join('\n'), start, {
    grammar: defaultGrammar(),
    model: context.model as DeviceModel | undefined,
  });
  const out = session.lines.map((l) => prompt(l.before));
  // Blank lines are dropped by the session; keep one prompt per given line.
  while (out.length < lines.length) out.push(prompt(session.final));
  out.push(prompt(session.final));
  return out;
}

/** Prompts of a `type-command` terminal, which starts in user EXEC (D-CMD-01). */
export function commandPrompts(lines: string[], context: CliContext | undefined): string[] {
  return promptsFor(lines, context, isIosContext(context) ? commandStart(context) : undefined);
}

/**
 * Hostname for a command's example prompt: R1 for routing topics and router-only modes, SW1
 * otherwise, so `show ip ospf neighbor` is not shown on a switch.
 */
export function exampleHost(atom: { mode?: string }, domain?: string): string {
  const routerMode = atom.mode?.startsWith('config-router') || atom.mode === 'config-subif';
  return domain === 'routing' || routerMode ? 'R1' : 'SW1';
}

/** Example prompt of a host shell (spec A.28): Windows `C:\>`, Linux `$`, macOS `%`. */
export function hostPrompt(mode: string | undefined): string {
  if (mode === 'host-windows') return 'C:\\>';
  if (mode === 'host-linux') return '$';
  if (mode === 'host-macos') return '%';
  return '';
}
