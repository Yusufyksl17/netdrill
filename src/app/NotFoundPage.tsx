import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="font-mono text-sm text-danger">
        % Invalid input detected at &apos;^&apos; marker.
      </p>
      <Link to="/" className="text-accent underline underline-offset-4">
        Back to Home
      </Link>
    </section>
  );
}
