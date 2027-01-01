import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '@/app/routes';
import { updateSettings } from '@/app/settings';
import { EXAM } from '@/core/srs/config';
import { db } from '@/data/db';

describe('exam mode', () => {
  beforeEach(async () => {
    await db.attempts.clear();
    updateSettings({ onboarded: true, studiedTopics: [] });
  });

  it('runs without feedback, then shows the score and a review', async () => {
    render(
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/review/exam'] })} />,
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Start exam' }, { timeout: 5000 }),
    );
    expect(screen.getByLabelText('Time left')).toHaveTextContent(`${EXAM.minutes}:00`);
    // No Check, no hint, no "I don't know": only Skip and Next. Exact names, so an answer option
    // such as "... to a known destination" does not match.
    expect(
      screen.queryByRole('button', { name: /^(Check|Check my work|Hint|I don't know)$/ }),
    ).not.toBeInTheDocument();
    for (let i = 0; i < EXAM.length; i++) {
      await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
    }
    expect(await screen.findByText('Exam finished')).toBeInTheDocument();
    expect(screen.getByText(`0/${EXAM.length}`)).toBeInTheDocument();
    // Skipped questions are not saved as answers.
    expect(await db.attempts.count()).toBe(0);

    await userEvent.click(screen.getByRole('button', { name: 'Review answers' }));
    const feedback = screen.getByRole('region', { name: 'Feedback' });
    expect(within(feedback).getByText('Not answered')).toBeInTheDocument();
    expect(within(feedback).getByRole('button', { name: 'Next' })).toBeInTheDocument();
    // Twenty clicks through full question screens take a while on a busy CI machine.
  }, 30_000);

  it("shows the learner's own answers in the review (D-UX-12)", async () => {
    render(
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/review/exam'] })} />,
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Start exam' }, { timeout: 5000 }),
    );
    // Answer the choice questions with their first option, skip the rest.
    let answered = 0;
    for (let i = 0; i < EXAM.length; i++) {
      const options = screen.queryByRole('group', { name: 'Options' });
      if (options) {
        await userEvent.click(within(options).getAllByRole('button')[0]!);
        await userEvent.click(screen.getByRole('button', { name: /^(Next|Finish)$/ }));
        answered += 1;
      } else {
        await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
      }
    }
    expect(await screen.findByText('Exam finished')).toBeInTheDocument();
    if (answered === 0) return;

    await userEvent.click(screen.getByRole('button', { name: 'Review answers' }));
    // The results screen unmounted the questions before, so the review showed blank answers.
    for (let i = 0; i < EXAM.length; i++) {
      const options = screen.queryByRole('group', { name: 'Options' });
      if (options) {
        expect(within(options).getByText('Your answer')).toBeInTheDocument();
        expect(within(options).getAllByRole('button', { pressed: true })).toHaveLength(1);
        return;
      }
      const feedback = screen.getByRole('region', { name: 'Feedback' });
      await userEvent.click(within(feedback).getByRole('button', { name: /Next|Back to results/ }));
    }
    throw new Error('no choice question in the review');
  }, 30_000);
});
