import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '@/app/routes';
import { updateSettings } from '@/app/settings';
import { gradeQuestion, makeVariant, type QuestionResult } from '@/core/content';
import { db } from '@/data/db';
import { practiceContent, type PracticeQuestion } from '@/data/practice';
import { ChoiceView } from '@/features/practice/questions/ChoiceView';
import { FillBlankView } from '@/features/practice/questions/FillBlankView';
import { MatchView } from '@/features/practice/questions/MatchView';
import { OrderLinesView } from '@/features/practice/questions/OrderLinesView';
import { TypeCommandView } from '@/features/practice/questions/TypeCommandView';
import type { Draft, QuestionViewProps } from '@/features/practice/questions/types';

function question(id: string): PracticeQuestion {
  const q = practiceContent().questions.get(id);
  if (!q) throw new Error(`no question ${id}`);
  return makeVariant(q, 1).question;
}

/** Renders one question view with a Check button, like the session player does. */
function Harness({
  q,
  View,
}: {
  q: PracticeQuestion;
  View: (props: QuestionViewProps<never>) => React.ReactNode;
}) {
  const [draft, setDraft] = useState<Draft>();
  const [result, setResult] = useState<QuestionResult>();
  const check = () => draft && setResult(gradeQuestion(q, draft.response));
  const Any = View as (props: QuestionViewProps) => React.ReactNode;
  return (
    <MemoryRouter>
      <Any question={q} seed={7} result={result} onDraft={setDraft} onSubmit={check} />
      <button type="button" disabled={!draft} onClick={check}>
        Check
      </button>
      <p data-testid="outcome">{result?.outcome ?? ''}</p>
      <p data-testid="assisted">{draft?.assisted ? 'yes' : 'no'}</p>
    </MemoryRouter>
  );
}

const outcome = () => screen.getByTestId('outcome').textContent;

beforeEach(() => {
  updateSettings({ answerMode: 'type', cliHelp: true });
});

describe('question screens (spec §8.10: answer → feedback)', () => {
  it('mcq: tap an option, check, see the right one', async () => {
    const q = question('trunking.vtp-defaults.multi.001');
    render(<Harness q={q} View={ChoiceView} />);
    const options = screen.getByRole('group', { name: 'Options' });
    await userEvent.click(within(options).getByRole('button', { name: /Server mode/ }));
    await userEvent.click(within(options).getByRole('button', { name: /VTP version 1/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(outcome()).toBe('correct');
  });

  it('mcq: keys 1–5 choose an option', async () => {
    const q = question('trunking.vtp-defaults.multi.001');
    render(<Harness q={q} View={ChoiceView} />);
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    await userEvent.keyboard('1');
    expect(screen.getByRole('button', { name: 'Check' })).toBeEnabled();
  });

  it('match: tap an item, then its answer', async () => {
    const q = question('trunking.allowed-vlan-add.match.001');
    if (q.type !== 'match') throw new Error('expected match');
    render(<Harness q={q} View={MatchView} />);
    for (const pair of q.pairs) {
      await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${pair.left}`) }));
      const answers = screen.getByRole('group', { name: 'Answers' });
      await userEvent.click(within(answers).getByRole('button', { name: pair.right }));
    }
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(outcome()).toBe('correct');
  });

  it('match: a right pair turns done; a wrong first try is remembered', async () => {
    const q = question('trunking.allowed-vlan-add.match.001');
    if (q.type !== 'match') throw new Error('expected match');
    render(<Harness q={q} View={MatchView} />);
    const items = screen.getByRole('group', { name: 'Items' });
    const answers = screen.getByRole('group', { name: 'Answers' });
    const [first, second] = q.pairs;
    // Wrong pair first: nothing is matched.
    await userEvent.click(within(items).getByRole('button', { name: first!.left }));
    await userEvent.click(within(answers).getByRole('button', { name: second!.right }));
    expect(within(items).getByRole('button', { name: first!.left })).toBeEnabled();
    // Right pairs, answer tile first this time.
    for (const pair of q.pairs) {
      await userEvent.click(within(answers).getByRole('button', { name: pair.right }));
      await userEvent.click(
        within(items).getByRole('button', { name: new RegExp(`^${pair.left}`) }),
      );
      expect(
        within(items).getByRole('button', { name: new RegExp(`^${pair.left}`) }),
      ).toBeDisabled();
    }
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(outcome()).not.toBe('correct');
  });

  it('fill-blank: tap a word chip', async () => {
    const q = question('trunking.allowed-vlan-add.fill.001');
    render(<Harness q={q} View={FillBlankView} />);
    await userEvent.click(within(screen.getByRole('group', { name: 'Words' })).getByText('remove'));
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(outcome()).toBe('incorrect');
  });

  it('order-lines: tap lines in order; distractors stay out', async () => {
    const q = question('trunking.mode-trunk.order.001');
    if (q.type !== 'order-lines') throw new Error('expected order-lines');
    render(<Harness q={q} View={OrderLinesView} />);
    for (const line of q.lines) {
      await userEvent.click(within(screen.getByRole('group', { name: 'Lines' })).getByText(line));
    }
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(outcome()).toBe('correct');
  });

  it('order-lines: Check waits for every step; wrong lines are marked', async () => {
    const q = question('trunking.mode-trunk.order.001');
    if (q.type !== 'order-lines') throw new Error('expected order-lines');
    render(<Harness q={q} View={OrderLinesView} />);
    const tray = () => screen.getByRole('group', { name: 'Lines' });
    await userEvent.click(within(tray()).getByText(q.lines[0]!));
    await userEvent.click(within(tray()).getByText(q.lines[1]!));
    expect(screen.getByText(`2 / ${q.lines.length} lines`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    await userEvent.click(within(tray()).getByText(q.distractors![0]!));
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(outcome()).toBe('incorrect');
    expect(screen.getByRole('button', { name: `Right: ${q.lines[0]}` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Wrong: ${q.distractors![0]}` })).toBeInTheDocument();
  });

  it('type-command: no grading while typing; Enter checks', async () => {
    const q = question('trunking.mode-trunk.type.001');
    render(<Harness q={q} View={TypeCommandView} />);
    const input = screen.getByRole('textbox', { name: 'Command' });
    // The terminal starts at SW1> (D-CMD-01): Enter moves on until an empty line checks.
    expect(screen.getByText('SW1>')).toBeInTheDocument();
    await userEvent.type(input, 'en{enter}conf t{enter}int g0/1{enter}sw');
    expect(outcome()).toBe('');
    expect(screen.queryByText(/Invalid input/)).not.toBeInTheDocument();
    await userEvent.type(input, ' mo tr{enter}');
    expect(outcome()).toBe('');
    await userEvent.type(input, '{enter}');
    expect(outcome()).toBe('correct');
    expect(screen.getByTestId('assisted')).toHaveTextContent('no');
  });

  it('type-command: Tab completes like IOS and marks the answer helped', async () => {
    const q = question('trunking.mode-trunk.type.001');
    render(<Harness q={q} View={TypeCommandView} />);
    const input = screen.getByRole('textbox', { name: 'Command' });
    await userEvent.type(input, 'en{enter}conf t{enter}int g0/1{enter}sw');
    await userEvent.tab();
    expect(input).toHaveValue('switchport ');
    expect(input).toHaveFocus();
    expect(screen.getByTestId('assisted')).toHaveTextContent('yes');
    await userEvent.type(input, 'mode ?');
    expect(screen.getByText(/trunk/)).toBeInTheDocument();
    expect(input).toHaveValue('switchport mode ');
  });

  it('type-command: multi-line answers move the prompt with the mode', async () => {
    const q = question('vlans.create-name.type.001');
    if (q.type !== 'type-command') throw new Error('expected type-command');
    render(<Harness q={q} View={TypeCommandView} />);
    const input = screen.getByRole('textbox', { name: 'Command' });
    await userEvent.type(input, 'enable{enter}');
    expect(screen.getByText('SW1#')).toBeInTheDocument();
    await userEvent.type(input, 'configure terminal{enter}');
    await userEvent.type(input, `${q.answer.lines[0]}{enter}`);
    expect(screen.getByText('SW1(config-vlan)#')).toBeInTheDocument();
    expect(outcome()).toBe('');
    await userEvent.type(input, `${q.answer.lines[1]}{enter}{enter}`);
    expect(outcome()).toBe('correct');
  });

  it('type-command: the token builder builds the answer from chips', async () => {
    const q = question('trunking.mode-trunk.type.001');
    render(<Harness q={q} View={TypeCommandView} />);
    await userEvent.click(screen.getByRole('button', { name: 'Tokens' }));
    // The way into interface mode is typed for you (D-CMD-01).
    expect(screen.getByText('configure terminal')).toBeInTheDocument();
    expect(screen.getByText('SW1(config-if)#')).toBeInTheDocument();
    const tray = screen.getByRole('group', { name: 'Tokens' });
    for (const word of ['switchport', 'mode', 'trunk']) {
      await userEvent.click(within(tray).getAllByRole('button', { name: word })[0]!);
    }
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(outcome()).toBe('correct');
  });
});

/** Wait for the next question; a Learn card (L0) for a new command is passed with "Got it". */
async function nextQuestion(): Promise<HTMLElement | undefined> {
  for (;;) {
    // A match question has no Check button: it checks itself.
    const found = await waitFor(
      () => {
        const el =
          screen.queryByRole('button', { name: /^(Check|Got it)$/ }) ??
          screen.queryByRole('group', { name: 'Items' });
        if (!el) throw new Error('no question yet');
        return el;
      },
      { timeout: 5000 },
    ).catch(() => undefined);
    if (found?.textContent !== 'Got it') return found;
    await userEvent.click(found);
  }
}

describe('practice flow', () => {
  beforeEach(async () => {
    await db.attempts.clear();
  });

  function renderAt(path: string) {
    render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);
  }

  it('shows the topics that have questions', async () => {
    renderAt('/practice');
    expect(
      await screen.findByRole('link', { name: /VLANs and access ports/ }, { timeout: 5000 }),
    ).toHaveAttribute('href', '/practice/vlans');
    // Every topic has questions since Phase 8, so nothing is listed as coming.
    expect(screen.getByRole('link', { name: /Windows\/macOS\/Linux IP commands/ })).toHaveAttribute(
      'href',
      '/practice/host-os',
    );
    expect(screen.queryByText(/more topics coming/)).not.toBeInTheDocument();
  });

  it('lists scenario sets on a topic and shows the problem above each step', async () => {
    renderAt('/practice/ospf');
    const link = await screen.findByRole(
      'link',
      { name: /R1 and R2 are not neighbors/ },
      { timeout: 5000 },
    );
    expect(link).toHaveAttribute('href', '/scenario/ospf.no-neighbor');
    cleanup();
    renderAt('/scenario/ospf.no-neighbor');
    // A command new to the learner opens with its Learn card.
    await userEvent.click(await screen.findByRole('button', { name: 'Got it' }, { timeout: 5000 }));
    expect(await screen.findByText('Problem:', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/R1 and R2 share 10\.0\.12\.0\/30/)).toBeInTheDocument();
  }, 20_000);

  it('offers Commands and Quiz on a topic, and Commands only asks typing questions', async () => {
    renderAt('/practice/vlans');
    expect(
      await screen.findByRole('link', { name: /Commands.*Type IOS commands/ }, { timeout: 5000 }),
    ).toHaveAttribute('href', '/session/vlans?mode=commands');
    expect(screen.getByRole('link', { name: /Quiz/ })).toHaveAttribute(
      'href',
      '/session/vlans?mode=quiz',
    );
    expect(screen.getByText(/^0 of \d+ questions solved$/)).toBeInTheDocument();
  });

  it('a finished activity keeps its count and says how long the review is (D-UX-10)', async () => {
    const typing = (practiceContent().byTopic.get('nat') ?? []).filter(
      (q) => q.type === 'type-command',
    );
    await db.attempts.bulkAdd(
      typing.map((q) => ({
        id: crypto.randomUUID(),
        questionId: q.id,
        questionRev: q.rev,
        answeredAt: new Date().toISOString(),
        outcome: 'correct' as const,
        rating: 2 as const,
        answerMode: 'typed' as const,
        hintsUsed: 0,
        guessed: false,
        synced: 0 as const,
      })),
    );
    renderAt('/practice/nat');
    const card = await screen.findByRole(
      'link',
      { name: /Commands.*Done · Review \d+ questions/ },
      { timeout: 5000 },
    );
    expect(card).toHaveTextContent(`${typing.length}/${typing.length}`);
    const review = Number(/Review (\d+) questions/.exec(card.textContent ?? '')![1]);
    // Templates with parameters come back with new values, so the review is longer.
    expect(review).toBeGreaterThan(typing.length);
    // The Quiz card is not finished and keeps its description.
    expect(screen.getByRole('link', { name: /Quiz.*Choose, match/ })).toBeInTheDocument();
    cleanup();
    renderAt('/session/nat?mode=commands');
    expect(await screen.findByText(`1/${review}`, {}, { timeout: 5000 })).toBeInTheDocument();
  }, 20_000);

  it('Start over sets one topic back to 0 and leaves the others (D-UX-11)', async () => {
    const earlier = new Date(Date.now() - 60_000).toISOString();
    const pick = (topic: string) =>
      (practiceContent().byTopic.get(topic) ?? []).filter((q) => q.type === 'type-command');
    const rows = [...pick('nat').slice(0, 3), ...pick('vlans').slice(0, 2)].map((q) => ({
      id: crypto.randomUUID(),
      questionId: q.id,
      questionRev: q.rev,
      answeredAt: earlier,
      outcome: 'correct' as const,
      rating: 3 as const,
      answerMode: 'typed' as const,
      hintsUsed: 0,
      guessed: false,
      synced: 0 as const,
    }));
    await db.attempts.bulkAdd(rows);
    updateSettings({ topicResets: {} });
    renderAt('/practice/nat');
    expect(
      await screen.findByText(/^3 of \d+ questions solved$/, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start over' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Start this topic over' });
    // Cancel changes nothing.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText(/^3 of \d+ questions solved$/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Start over' }),
    );
    expect(await screen.findByText(/^0 of \d+ questions solved$/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('This topic starts fresh');
    // Nothing is left to reset, so the link is gone; the answers themselves are kept (streak).
    expect(screen.queryByRole('button', { name: 'Start over' })).not.toBeInTheDocument();
    expect(await db.attempts.count()).toBe(5);
    cleanup();
    renderAt('/practice/vlans');
    expect(
      await screen.findByText(/^2 of \d+ questions solved$/, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    cleanup();
    // A topic never started shows no Start over.
    renderAt('/practice/ospf');
    expect(
      await screen.findByText(/^0 of \d+ questions solved$/, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start over' })).not.toBeInTheDocument();
    updateSettings({ topicResets: {} });
  }, 20_000);

  it('a new command: Learn card first, and the answer right after it counts as helped', async () => {
    renderAt('/session/cli-basics?atom=cli-basics.show-history&n=1');
    // `enable`, typed on the way to the answer, is taught first (D-QA-08).
    const gotIt = await screen.findByRole('button', { name: 'Got it' }, { timeout: 5000 });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Enter privileged EXEC');
    await userEvent.click(gotIt);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Show recent commands');
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    // No hint of its own: the pattern from the command's syntax, without giving it away.
    await userEvent.click(screen.getByRole('button', { name: /Hint/ }));
    expect(screen.getByText(/Pattern:/)).toHaveTextContent('Pattern: show …');
    await userEvent.type(screen.getByRole('textbox', { name: 'Command' }), 'show history');
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    await waitFor(async () => expect(await db.attempts.count()).toBe(1));
    const [attempt] = await db.attempts.toArray();
    expect(attempt).toMatchObject({ outcome: 'correct', rating: 2 });
  });

  it('a Commands session shows only typing questions', async () => {
    renderAt('/session/vlans?mode=commands&n=3');
    for (let i = 0; i < 3; i++) {
      await nextQuestion();
      expect(screen.getByRole('textbox', { name: 'Command' })).toBeInTheDocument();
      await userEvent.type(screen.getByRole('textbox', { name: 'Command' }), 'show vlan brief');
      await userEvent.click(screen.getByRole('button', { name: 'Check' }));
      await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
      if (screen.queryByText(/Session complete|Great session/)) break;
    }
  }, 15_000);

  it('runs a session: question, feedback, summary, and saves the attempts', async () => {
    renderAt('/session/cli-basics?atom=cli-basics.enable&n=2');
    for (let i = 0; i < 6; i++) {
      const check = await nextQuestion();
      if (!check) break;
      // Answer anything: the first option, word, line, or a typed command.
      const input = screen.queryByRole('textbox', { name: 'Command' });
      const items = screen.queryByRole('group', { name: 'Items' });
      if (items) {
        // Match: tap an item, then answers until it is matched; the round checks itself.
        for (const item of within(items).getAllByRole('button')) {
          for (const answer of within(screen.getByRole('group', { name: 'Answers' })).getAllByRole(
            'button',
          )) {
            if (item.hasAttribute('disabled')) break;
            if (answer.hasAttribute('disabled')) continue;
            await userEvent.click(item);
            await userEvent.click(answer);
          }
        }
        await screen.findByRole('region', { name: 'Feedback' }, { timeout: 3000 });
        await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
        if (screen.queryByText(/Session complete|Great session/)) break;
        continue;
      }
      if (input) await userEvent.type(input, 'enable');
      else {
        const group =
          screen.queryByRole('group', { name: 'Options' }) ??
          screen.queryByRole('group', { name: 'Words' }) ??
          screen.queryByRole('group', { name: 'Lines' }) ??
          screen.queryByRole('group', { name: 'Answers' }) ??
          screen.queryByRole('group', { name: 'Tokens' });
        if (group?.getAttribute('aria-label') === 'Lines') {
          // Order-lines needs a line for every step before Check.
          while (screen.getByRole('button', { name: 'Check' }).hasAttribute('disabled')) {
            const free = within(group)
              .getAllByRole('button')
              .filter((b) => !b.hasAttribute('disabled'));
            if (free.length === 0) break;
            await userEvent.click(free[0]!);
          }
        } else if (group) {
          // Tap options in turn until Check is ready (match and multi-blank need several).
          const buttons = within(group).getAllByRole('button');
          for (const b of buttons) {
            await userEvent.click(b);
            if (!screen.getByRole('button', { name: 'Check' }).hasAttribute('disabled')) break;
          }
        }
      }
      await userEvent.click(screen.getByRole('button', { name: 'Check' }));
      expect(screen.getByRole('region', { name: 'Feedback' })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
      if (screen.queryByText(/Session complete|Great session/)) break;
    }
    expect(await screen.findByText(/Session complete|Great session/)).toBeInTheDocument();
    await act(async () => {
      expect(await db.attempts.count()).toBeGreaterThanOrEqual(2);
    });
  }, 15_000);

  it('opens an atom page from the Library', async () => {
    renderAt('/library');
    await userEvent.click(
      await screen.findByRole('link', { name: /Create a VLAN/ }, { timeout: 5000 }),
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create a VLAN' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Practise this command/ })).toHaveAttribute(
      'href',
      '/session/vlans?atom=vlans.vlan&n=5',
    );
  });
});
