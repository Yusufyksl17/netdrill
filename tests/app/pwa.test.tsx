import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { InstallCard, OfflineBadge } from '@/app/layout/Pwa';
import { countSessionDone, installPwa, sessionsDone } from '@/app/pwa';

function fireInstallPrompt() {
  const ev = new Event('beforeinstallprompt') as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  };
  ev.prompt = vi.fn(() => Promise.resolve());
  ev.userChoice = Promise.resolve({ outcome: 'accepted' });
  act(() => {
    window.dispatchEvent(ev);
  });
  return ev;
}

describe('PWA', () => {
  beforeAll(() => installPwa());
  beforeEach(() => localStorage.clear());

  it('shows Offline in the header while the device is offline', () => {
    render(<OfflineBadge />);
    expect(screen.queryByText('Offline')).not.toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByText('Offline')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByText('Offline')).not.toBeInTheDocument();
  });

  it('offers install only after the second finished session', async () => {
    const ev = fireInstallPrompt();
    countSessionDone();
    const { unmount } = render(<InstallCard />);
    expect(screen.queryByText('Install NetDrill')).not.toBeInTheDocument();
    unmount();

    countSessionDone();
    expect(sessionsDone()).toBe(2);
    render(<InstallCard />);
    await userEvent.click(screen.getByRole('button', { name: 'Install' }));
    expect(ev.prompt).toHaveBeenCalled();
    expect(screen.queryByText('Install NetDrill')).not.toBeInTheDocument();
  });

  it('stays hidden after "Not now"', async () => {
    fireInstallPrompt();
    countSessionDone();
    countSessionDone();
    const { unmount } = render(<InstallCard />);
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByText('Install NetDrill')).not.toBeInTheDocument();
    unmount();
    render(<InstallCard />);
    expect(screen.queryByText('Install NetDrill')).not.toBeInTheDocument();
  });
});
