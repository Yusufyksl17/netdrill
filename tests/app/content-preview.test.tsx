import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { routes } from '@/app/routes';

function renderAt(path: string) {
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);
}

describe('content preview', () => {
  it('shows the seed content and that it grades itself', async () => {
    renderAt('/content-preview');
    expect(
      await screen.findByRole(
        'heading',
        { level: 1, name: 'Content preview' },
        { timeout: 20_000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Every item grades itself correct/)).toBeInTheDocument();
    expect(screen.queryAllByText('Self-grade:').length).toBeGreaterThan(0);
    for (const outcome of screen.getAllByText(/^(correct|partial|incorrect)$/)) {
      expect(outcome.textContent).toBe('correct');
    }
    // The page grades every item of the first topic; slow under a full parallel run.
  }, 30_000);

  it('switches topics and grades a typed answer', async () => {
    renderAt('/content-preview');
    const topics = await screen.findByRole('group', { name: 'Topic' }, { timeout: 5000 });
    await userEvent.click(within(topics).getByRole('button', { name: /802\.1Q trunks/ }));
    expect(screen.getByText('trunking.mode-trunk.type.001')).toBeInTheDocument();

    const card = screen.getByText('trunking.mode-trunk.type.001').closest('li')!;
    const box = within(card).getByRole('textbox');
    // Nothing is graded while typing.
    await userEvent.type(box, 'en{enter}conf t{enter}int g0/1{enter}sw');
    expect(within(card).getByRole('status')).toHaveTextContent('');
    await userEvent.type(box, ' mo tr{Control>}{enter}{/Control}');
    expect(within(card).getByRole('status')).toHaveTextContent('Correct');
    // Editing the answer clears the old result.
    await userEvent.type(box, 'x');
    expect(within(card).getByRole('status')).toHaveTextContent('');
    await userEvent.click(within(card).getByRole('button', { name: 'Check' }));
    expect(within(card).getByRole('status')).toHaveTextContent('Not yet');
  });

  it('is linked from the profile page', () => {
    renderAt('/profile');
    expect(screen.getByRole('link', { name: 'Content preview' })).toHaveAttribute(
      'href',
      '/content-preview',
    );
  });
});
