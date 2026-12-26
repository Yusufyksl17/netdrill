import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '@/app/routes';
import { PORTS } from '@/core/drills/ports';
import { makeRound } from '@/core/drills/subnet';
import { db } from '@/data/db';
import { loadSubnetBest } from '@/data/drills';

const NOW = 1_763_100_000_000;

beforeEach(async () => {
  await db.kv.clear();
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('Practice page drills', () => {
  it('links to both drills', async () => {
    renderAt('/practice');
    expect(
      (await screen.findByRole('link', { name: /Subnetting/ }, { timeout: 5000 })).getAttribute(
        'href',
      ),
    ).toBe('/drill/subnetting');
    expect(screen.getByRole('link', { name: /Port numbers/ }).getAttribute('href')).toBe(
      '/drill/ports',
    );
  });
});

describe('subnetting drill', () => {
  it('plays a round: right and wrong answers, steps, score and best', async () => {
    const user = userEvent.setup();
    renderAt('/drill/subnetting');
    await user.click(await screen.findByRole('button', { name: 'Start' }, { timeout: 5000 }));
    const round = makeRound('easy', 10, NOW % 1_000_000_007);
    for (const [i, q] of round.entries()) {
      const wrong = i === 0;
      if (q.choices) {
        const pick = wrong ? q.choices.find((c) => c !== q.answer)! : q.answer;
        await user.click(screen.getByRole('button', { name: new RegExp(`^${pick}$`, 'i') }));
      } else {
        await user.type(screen.getByLabelText('Your answer'), wrong ? '1' : q.answer);
        if (wrong && q.answer.includes('.'))
          await user.type(screen.getByLabelText('Your answer'), '.2.3.4');
        await user.click(screen.getByRole('button', { name: 'Check' }));
      }
      expect(screen.getByText(wrong ? /Not quite/ : /Right!/)).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Continue' }));
    }
    expect(await screen.findByRole('heading', { name: '9/10' })).toBeTruthy();
    await waitFor(async () => expect((await loadSubnetBest()).easy).toBe(9));
  });
});

describe('port cards', () => {
  it('shows every port once: Show answer, then Next; a new round has the same cards', async () => {
    const user = userEvent.setup();
    renderAt('/drill/ports');
    const n = PORTS.length;
    expect(await screen.findByText(`1/${n}`, undefined, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    const seen = new Set<string>();
    for (let i = 0; i < n; i++) {
      await user.click(screen.getByRole('button', { name: 'Show answer' }));
      const card = screen.getByRole('button', { name: /^.+: \d+$/ });
      seen.add(card.getAttribute('aria-label')!);
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    expect(seen.size).toBe(n);
    expect(screen.getByText('Round done')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Shuffle and go again/ }));
    expect(screen.getByText(`1/${n}`)).toBeTruthy();
  });
});

describe('exam topics on the topic page (D-P9-05)', () => {
  it('shows the v2.0 code, or says the topic is not in v2.0', async () => {
    renderAt('/practice/ospf');
    expect(
      (await screen.findByTestId('exam-topics', undefined, { timeout: 5000 })).textContent,
    ).toMatch(/v2\.0: 3\.3/);
    cleanup();
    renderAt('/practice/rip');
    expect(
      (await screen.findByTestId('exam-topics', undefined, { timeout: 5000 })).textContent,
    ).toMatch(/Not in CCNA v2\.0/);
    cleanup();
    renderAt('/practice/ai-netops');
    expect(
      (await screen.findByTestId('exam-topics', undefined, { timeout: 5000 })).textContent,
    ).toBe('Exam v2.0: 5.1, 5.2 (new in v2.0)');
  });
});
