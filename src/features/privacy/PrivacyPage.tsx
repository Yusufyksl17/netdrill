import type { ReactNode } from 'react';
import { Link } from 'react-router';

/** Privacy page (spec §8.5): what is stored, where, and how to delete it. */
export function PrivacyPage() {
  return (
    <article className="space-y-6 text-sm leading-relaxed">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Privacy</h1>
        <p className="text-muted">Short version: only what the app needs, nothing to track you.</p>
      </header>

      <Section title="Without an account">
        <p>
          Everything stays in your browser on this device (IndexedDB and local storage): your
          answers, your settings and the app theme. Nothing is sent anywhere. Clearing the
          browser&apos;s site data deletes it.
        </p>
      </Section>

      <Section title="With an account">
        <p>When you sign in, these are stored on the sync server:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Your email address, to send sign-in codes.</li>
          <li>
            Your answers: which question, when, right or wrong, the rating, hints used and how long
            it took. Not what you typed.
          </li>
          <li>Learning settings: daily goal, new questions per day, exam date, studied topics.</li>
        </ul>
        <p>
          No name, no password, no analytics, no advertising and no cookies for tracking. Your data
          is not sold or shared.
        </p>
      </Section>

      <Section title="Where">
        <p>
          The sync server is a Supabase project in the EU (Frankfurt). Supabase sends the sign-in
          emails and keeps short-lived security logs of sign-ins (for example time and IP address).
          The website itself is served by Vercel, which keeps standard request logs. Each learner
          can read only their own rows (row level security).
        </p>
      </Section>

      <Section title="Your choices">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Download my data</strong> (Profile → Your data) saves all your answers and
            settings as a JSON file, with or without an account.
          </li>
          <li>
            <strong>Delete account</strong> (Profile → Account and sync) deletes your account, email
            and every answer and setting on the server at once. It cannot be undone. Progress on the
            device you use stays there until you erase it.
          </li>
          <li>
            <strong>Erase progress on this device</strong> (Profile → Your data, when signed out)
            deletes the answers stored in this browser.
          </li>
        </ul>
      </Section>

      <p className="text-muted">
        <Link to="/profile" className="underline">
          Back to Profile
        </Link>
      </p>
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
