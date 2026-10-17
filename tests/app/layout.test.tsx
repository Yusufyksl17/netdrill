import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { routes } from '@/app/routes';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('app shell', () => {
  it('shows all five sections in the main navigation', () => {
    renderAt('/profile');
    const [sidebar] = screen.getAllByRole('navigation', { name: 'Main' });
    for (const label of ['Home', 'Practice', 'Review', 'Library', 'Profile']) {
      expect(within(sidebar!).getByRole('link', { name: label })).toBeInTheDocument();
    }
  });

  it('navigates between sections and marks the active link', async () => {
    renderAt('/profile');
    expect(screen.getByRole('heading', { level: 1, name: 'Profile' })).toBeInTheDocument();

    const [sidebar] = screen.getAllByRole('navigation', { name: 'Main' });
    await userEvent.click(within(sidebar!).getByRole('link', { name: 'Library' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Library' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(within(sidebar!).getByRole('link', { name: 'Library' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('shows a not-found page for unknown URLs', () => {
    renderAt('/does-not-exist');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});

describe('theme', () => {
  it('defaults to dark and switches to light from Profile', async () => {
    document.documentElement.dataset.theme = 'dark';
    renderAt('/profile');

    await userEvent.click(screen.getByRole('button', { name: 'Light' }));

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('netdrill.theme')).toBe('light');
  });
});

describe('engine playground', () => {
  it('shows normalised commands and IOS errors for typed lines', async () => {
    renderAt('/playground');
    const input = await screen.findByLabelText('Commands');
    await userEvent.clear(input);
    await userEvent.type(input, 'en{enter}conf t{enter}c');
    expect(screen.getByText('→ configure terminal', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/% Invalid input detected|% Ambiguous command/)).toBeInTheDocument();
  });

  it('is reachable from Profile', () => {
    renderAt('/profile');
    expect(screen.getByRole('link', { name: 'Engine playground' })).toHaveAttribute(
      'href',
      '/playground',
    );
  });
});
