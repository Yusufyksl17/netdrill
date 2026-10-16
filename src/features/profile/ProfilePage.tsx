import { BookOpenCheck, Moon, Sun, Terminal } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { getTheme, setTheme, type Theme } from '@/app/theme';
import { PagePlaceholder } from '@/components/PagePlaceholder';
import { Button } from '@/components/ui/button';

export function ProfilePage() {
  const [theme, setThemeState] = useState<Theme>(getTheme);

  function choose(next: Theme) {
    setTheme(next);
    setThemeState(next);
  }

  return (
    <PagePlaceholder
      title="Profile"
      description="Stats, account and sync, settings."
      phase="Phase 4 (stats) and Phase 6 (account + sync)"
    >
      <section aria-labelledby="appearance-title" className="space-y-3">
        <h2 id="appearance-title" className="text-lg font-semibold">
          Appearance
        </h2>
        <div role="group" aria-label="Theme" className="flex gap-2">
          <Button
            variant={theme === 'dark' ? 'default' : 'outline'}
            aria-pressed={theme === 'dark'}
            onClick={() => choose('dark')}
          >
            <Moon aria-hidden="true" /> Dark
          </Button>
          <Button
            variant={theme === 'light' ? 'default' : 'outline'}
            aria-pressed={theme === 'light'}
            onClick={() => choose('light')}
          >
            <Sun aria-hidden="true" /> Light
          </Button>
        </div>
      </section>

      <section aria-labelledby="dev-title" className="space-y-2">
        <h2 id="dev-title" className="text-lg font-semibold">
          Developer tools
        </h2>
        <p className="text-sm text-muted">
          Try the command engine directly (abbreviations, modes and IOS error messages), or browse
          the question content and check that every item grades itself.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/playground">
              <Terminal aria-hidden="true" /> Engine playground
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/content-preview">
              <BookOpenCheck aria-hidden="true" /> Content preview
            </Link>
          </Button>
        </div>
      </section>

      <section aria-labelledby="about-title" className="space-y-2">
        <h2 id="about-title" className="text-lg font-semibold">
          About
        </h2>
        <p className="text-sm text-muted">
          NetDrill is an independent learning project and is not affiliated with, endorsed by or
          sponsored by Cisco Systems, Inc. Cisco, CCNA, Cisco IOS and Packet Tracer are trademarks
          or registered trademarks of Cisco Systems, Inc. All questions are original and do not
          contain exam content.
        </p>
        <p className="text-sm text-muted">Code: MIT licence. Question content: CC BY-SA 4.0.</p>
      </section>
    </PagePlaceholder>
  );
}
