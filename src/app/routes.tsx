import type { RouteObject } from 'react-router';
import { AppLayout } from '@/app/layout/AppLayout';
import { lazyPage } from '@/app/lazy';
import { NotFoundPage } from '@/app/NotFoundPage';
import { RouteError } from '@/app/RouteError';
import { LazyContentPreviewPage } from '@/features/content-preview/LazyContentPreviewPage';
import { LazyPlaygroundPage } from '@/features/playground/LazyPlaygroundPage';
import { HomeRoute } from '@/features/home/HomeRoute';
import { ProfilePage } from '@/features/profile/ProfilePage';

// Pages that need the content packs and the engine load on demand.
const ReviewPage = lazyPage(() => import('@/features/review/ReviewPage').then((m) => m.ReviewPage));
const WelcomePage = lazyPage(() =>
  import('@/features/onboarding/WelcomePage').then((m) => m.WelcomePage),
);
const ReviewSessionPage = lazyPage(() =>
  import('@/features/practice/SessionPage').then((m) => m.ReviewSessionPage),
);
const ExamPage = lazyPage(() => import('@/features/review/ExamPage').then((m) => m.ExamPage));
const PracticePage = lazyPage(() =>
  import('@/features/practice/PracticePage').then((m) => m.PracticePage),
);
const TopicPage = lazyPage(() => import('@/features/practice/TopicPage').then((m) => m.TopicPage));
const ScenarioSessionPage = lazyPage(() =>
  import('@/features/practice/SessionPage').then((m) => m.ScenarioSessionPage),
);
const SessionPage = lazyPage(() =>
  import('@/features/practice/SessionPage').then((m) => m.SessionPage),
);
const LibraryPage = lazyPage(() =>
  import('@/features/library/LibraryPage').then((m) => m.LibraryPage),
);
const PrivacyPage = lazyPage(() =>
  import('@/features/privacy/PrivacyPage').then((m) => m.PrivacyPage),
);
const ExplainerPage = lazyPage(() =>
  import('@/features/explainers/ExplainerPage').then((m) => m.ExplainerPage),
);
const SubnetDrillPage = lazyPage(() =>
  import('@/features/drills/SubnetDrillPage').then((m) => m.SubnetDrillPage),
);
const PortsDrillPage = lazyPage(() =>
  import('@/features/drills/PortsDrillPage').then((m) => m.PortsDrillPage),
);
const AtomPage = lazyPage(() => import('@/features/library/AtomPage').then((m) => m.AtomPage));

export const routes: RouteObject[] = [
  {
    // One friendly error screen for every page (a failed lazy chunk reloads once).
    errorElement: <RouteError />,
    children: [
      // The session player is full screen, without the navigation (spec §7.2).
      { path: 'session/:topicId', element: <SessionPage /> },
      { path: 'scenario/:scenarioId', element: <ScenarioSessionPage /> },
      { path: 'review/session', element: <ReviewSessionPage /> },
      { path: 'review/exam', element: <ExamPage /> },
      { path: 'welcome', element: <WelcomePage /> },
      { path: 'explain/:explainerId', element: <ExplainerPage /> },
      { path: 'drill/subnetting', element: <SubnetDrillPage /> },
      { path: 'drill/ports', element: <PortsDrillPage /> },
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <HomeRoute /> },
          { path: 'practice', element: <PracticePage /> },
          { path: 'practice/:topicId', element: <TopicPage /> },
          { path: 'review', element: <ReviewPage /> },
          { path: 'library', element: <LibraryPage /> },
          { path: 'library/:atomId', element: <AtomPage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'privacy', element: <PrivacyPage /> },
          {
            path: 'playground',
            element: <LazyPlaygroundPage />,
          },
          { path: 'content-preview', element: <LazyContentPreviewPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
