import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { routes } from '@/app/routes';
import { updateSettings } from '@/app/settings';
import { LocText } from '@/components/LocText';
import { localized, pick } from '@/core/content/localize';
import type { Localized } from '@/core/content/schema';
import { loadBundledContent } from '@/data/content';
import { practiceContent } from '@/data/practice';
import { loadTranslations } from '@/data/translations';
import { eachLocalized, textKey } from '@/core/content/textKey';
import trPack from 'virtual:translations/tr';

const OPTS = { timeout: 5000 };

function renderAt(path: string) {
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);
}

beforeEach(() => updateSettings({ onboarded: true, explainLang: 'en' }));
afterEach(() => {
  cleanup();
  updateSettings({ explainLang: 'en' });
});

describe('translation packs (D-P9-10)', () => {
  it('fills the Turkish texts into the loaded content', async () => {
    expect(Object.keys(trPack).length).toBeGreaterThan(2000);
    await loadTranslations('tr');
    expect(practiceContent().atoms.get('cli-basics.enable')!.purpose.tr).toMatch(/privileged/);
  });

  it('has no two different English texts with the same key', () => {
    const seen = new Map<string, string>();
    eachLocalized(loadBundledContent().bundle, (t) => {
      const k = textKey(t.en);
      expect(seen.get(k) ?? t.en, k).toBe(t.en);
      seen.set(k, t.en);
    });
    expect(seen.size).toBeGreaterThan(2000);
  });
});

describe('explanation language (spec §4.8, D-P9-07)', () => {
  beforeAll(() => loadTranslations('tr'));

  it('falls back to English when a text has no translation', () => {
    expect(pick({ en: 'Hello', tr: 'Merhaba' }, 'tr')).toEqual({
      text: 'Merhaba',
      lang: 'tr',
      fallback: false,
    });
    expect(pick({ en: 'Hello' }, 'tr')).toEqual({ text: 'Hello', lang: 'en', fallback: true });
    expect(pick({ en: 'Hello', tr: 'Merhaba' }, 'en').fallback).toBe(false);
    expect(localized({ en: 'Hello' }, 'tr')).toBe('Hello');
  });

  it('every Learn card has a Turkish text that keeps the same code spans', () => {
    const spans = (s: string) => (s.match(/`[^`]+`/g) ?? []).sort();
    for (const atom of practiceContent().atoms.values()) {
      const texts: Localized[] = [
        atom.purpose,
        ...(atom.anatomy ?? []).map((a) => a.meaning),
        ...(atom.defaults ? [atom.defaults] : []),
        ...(atom.gotchas ?? []),
        ...(atom.lookFor ? [atom.lookFor] : []),
      ];
      for (const t of texts) {
        expect(t.tr, `${atom.id}: ${t.en}`).toBeTruthy();
        expect(spans(t.tr!), atom.id).toEqual(spans(t.en));
      }
    }
  });

  it('every explanation, hint and option feedback has a Turkish text that keeps code spans and placeholders', () => {
    const marks = (s: string) => (s.match(/`[^`]+`|\{[a-z0-9_]+\}/gi) ?? []).sort();
    const content = practiceContent();
    const texts = [
      ...[...content.questions.values()].flatMap((q) => [
        q.explanation,
        ...(q.hint ? [q.hint] : []),
        ...('optionFeedback' in q ? Object.values(q.optionFeedback ?? {}) : []),
      ]),
      ...[...content.misconceptions.values()].map((m) => m.feedback),
    ];
    expect(texts.length).toBeGreaterThan(1500);
    for (const t of texts) {
      expect(t.tr, t.en).toBeTruthy();
      expect(marks(t.tr!), t.en).toEqual(marks(t.en));
    }
  });

  it('Profile switches the Library card to Turkish', async () => {
    renderAt('/profile');
    const group = await screen.findByRole('group', { name: 'Explanation language' }, OPTS);
    await userEvent.click(within(group).getByRole('button', { name: 'Türkçe' }));
    cleanup();
    renderAt('/library/cli-basics.enable');
    expect(await screen.findByText(/privileged EXEC'e/, {}, OPTS)).toBeInTheDocument();
    expect(screen.queryByText('EN')).not.toBeInTheDocument();
  });

  it('shows an EN badge on a text that is not translated yet', () => {
    updateSettings({ explainLang: 'tr' });
    render(<LocText text={{ en: 'Only English' }} />);
    expect(screen.getByText('Only English')).toBeInTheDocument();
    expect(screen.getByText('EN')).toHaveAttribute('title', 'Not translated yet');
  });
});
