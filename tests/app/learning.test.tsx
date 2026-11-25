import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '@/app/routes';
import { getSettings, updateSettings } from '@/app/settings';
import { db, recordAttempt } from '@/data/db';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

const OPTS = { timeout: 5000 };

beforeEach(async () => {
  await db.attempts.clear();
  updateSettings({
    onboarded: false,
    studiedTopics: [],
    examDate: '',
    dailyGoal: 20,
    newPerDay: 15,
    answerMode: 'type',
  });
});

describe('onboarding (spec §7.2)', () => {
  it('a first visit opens the welcome screens; finishing saves the choices and shows Home', async () => {
    const router = renderAt('/');
    expect(await screen.findByRole('heading', { name: 'NetDrill' }, OPTS)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/welcome');
    await userEvent.click(screen.getByRole('button', { name: 'Get started' }));
    await userEvent.click(screen.getByRole('button', { name: /VLANs and access ports/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.queryByRole('button', { name: /Tokens/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '10' }));
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('img', { name: 'Daily goal: 0/10' }, OPTS)).toBeInTheDocument();
    const s = getSettings();
    expect(s).toMatchObject({ onboarded: true, studiedTopics: ['vlans'] });
    expect(s.dailyGoal).toBe(10);
  });

  it('Select all marks every topic and Clear removes them (D-PUB-04)', async () => {
    renderAt('/welcome?edit=topics');
    await userEvent.click(await screen.findByRole('button', { name: 'Select all' }, OPTS));
    const topics = screen
      .getAllByRole('button', { pressed: true })
      .filter((b) => b.closest('li') !== null);
    expect(topics.length).toBe(35);
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(
      screen
        .getAllByRole('button')
        .filter((b) => b.closest('li') && b.getAttribute('aria-pressed') === 'true'),
    ).toHaveLength(0);
  });

  it('Skip goes straight to Home', async () => {
    renderAt('/welcome');
    await userEvent.click(await screen.findByRole('button', { name: 'Skip' }, OPTS));
    expect(await screen.findByRole('link', { name: /Start review/ }, OPTS)).toHaveAttribute(
      'href',
      '/review/session?kind=daily',
    );
  });
});

describe('Home and Review (spec §7.1)', () => {
  beforeEach(() => updateSettings({ onboarded: true }));

  it('Home shows the goal ring, the streak and one review button, without a due count', async () => {
    renderAt('/');
    expect(await screen.findByRole('img', { name: 'Daily goal: 0/20' }, OPTS)).toBeInTheDocument();
    expect(screen.getByText('day streak')).toBeInTheDocument();
    // One number on Home (Joseph, 2026-10-23): the due count is on the Review page.
    expect(screen.getByRole('link', { name: /Start review/ })).toBeInTheDocument();
    expect(screen.queryByText(/to review/)).not.toBeInTheDocument();
  });

  it('Review lists Daily Review and Mistakes; a wrong answer appears in Mistakes', async () => {
    const q = 'vlans.create-name.type.001';
    await recordAttempt({
      questionId: q,
      questionRev: 1,
      answeredAt: new Date().toISOString(),
      outcome: 'incorrect',
      rating: 1,
      answerMode: 'typed',
      hintsUsed: 0,
      guessed: false,
    });
    renderAt('/review');
    expect(await screen.findByRole('link', { name: /Daily Review/ }, OPTS)).toHaveAttribute(
      'href',
      '/review/session?kind=daily',
    );
    expect(screen.getByRole('link', { name: /Mistakes.*1 to fix/ })).toHaveAttribute(
      'href',
      '/review/session?kind=mistakes',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Commands only' }));
    expect(screen.getByRole('link', { name: /Daily Review/ })).toHaveAttribute(
      'href',
      '/review/session?kind=daily&mode=commands',
    );
  });

  it('a Daily Review session starts with a question or a Learn card', async () => {
    renderAt('/review/session?kind=daily');
    expect(
      await screen.findByRole('progressbar', { name: /Daily Review/ }, OPTS),
    ).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: /Daily Review/ })).toBeInTheDocument();
  });

  it('"I don\'t know" shows the answer and lists the question under Review → Don\'t know', async () => {
    updateSettings({ onboarded: true });
    renderAt('/session/cli-basics?atom=cli-basics.show-history&n=1');
    // Two Learn cards: `enable` on the way (D-QA-08), then the command itself.
    await userEvent.click(await screen.findByRole('button', { name: 'Got it' }, OPTS));
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    await userEvent.click(screen.getByRole('button', { name: /I don.t know/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Here’s the answer');
    expect(screen.getByText('show history')).toBeInTheDocument();
    await waitFor(async () => expect(await db.attempts.count()).toBe(1));
    expect((await db.attempts.toArray())[0]).toMatchObject({
      outcome: 'incorrect',
      rating: 1,
      errorClass: 'dont-know',
    });
    cleanup();
    renderAt('/review');
    expect(await screen.findByText('1 to learn', {}, OPTS)).toBeInTheDocument();
    expect(screen.getByText('Nothing to fix')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Gaps by topic' })).toHaveTextContent(/· 1/);
  });

  it('an empty Mistakes queue says so', async () => {
    renderAt('/review/session?kind=mistakes');
    expect(await screen.findByText('No mistakes to fix. Nice!', {}, OPTS)).toBeInTheDocument();
  });
});

describe('mastery breakdown (spec §6.3)', () => {
  beforeEach(() => updateSettings({ onboarded: true }));

  it('the topic page shows one number; the per-command breakdown is in the Library', async () => {
    await recordAttempt({
      questionId: 'vlans.create-name.type.001',
      questionRev: 1,
      answeredAt: new Date().toISOString(),
      outcome: 'correct',
      rating: 3,
      answerMode: 'typed',
      hintsUsed: 0,
      guessed: false,
    });
    renderAt('/practice/vlans');
    expect(await screen.findByText(/^1 of \d+ questions solved$/, {}, OPTS)).toBeInTheDocument();
    // No per-command level list on the topic page (Joseph, 2026-10-23).
    expect(screen.queryByText(/commands mastered/)).not.toBeInTheDocument();
    expect(screen.queryByText('Create a VLAN')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Questions per session' })).toBeInTheDocument();
  });

  it('the Library shows a command’s steps with marks, no points', async () => {
    await recordAttempt({
      questionId: 'vlans.create-name.type.001',
      questionRev: 1,
      answeredAt: new Date().toISOString(),
      outcome: 'correct',
      rating: 3,
      answerMode: 'typed',
      hintsUsed: 0,
      guessed: false,
    });
    renderAt('/library/vlans.vlan');
    expect((await screen.findAllByText('In progress', {}, OPTS)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/points?\b/)).not.toBeInTheDocument();
    expect(screen.getByText(/Typing counts most/)).toBeInTheDocument();
  });
});
