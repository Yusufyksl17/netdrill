import { Navigate } from 'react-router';
import { lazyPage } from '@/app/lazy';
import { useSettings } from '@/app/settings';
import { useAttempts } from '@/data/db';

const HomePage = lazyPage(() => import('./HomePage').then((m) => m.HomePage));

/**
 * A first visit goes to Welcome before Home's content packs load, so the first screen paints
 * quickly (spec §8.11). Home keeps the same check for when it is reached another way.
 */
export function HomeRoute() {
  const settings = useSettings();
  const attempts = useAttempts();
  if (!settings.onboarded) {
    if (attempts === undefined) return null;
    if (attempts.length === 0) return <Navigate to="/welcome" replace />;
  }
  return <HomePage />;
}
