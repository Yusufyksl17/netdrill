import type { RouteObject } from 'react-router';
import { AppLayout } from '@/app/layout/AppLayout';
import { lazyPage } from '@/app/lazy';
import { NotFoundPage } from '@/app/NotFoundPage';
import { LazyContentPreviewPage } from '@/features/content-preview/LazyContentPreviewPage';
import { HomePage } from '@/features/home/HomePage';
import { LazyPlaygroundPage } from '@/features/playground/LazyPlaygroundPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { ReviewPage } from '@/features/review/ReviewPage';

// Pages that need the content packs and the engine load on demand.
const PracticePage = lazyPage(() =>
  import('@/features/practice/PracticePage').then((m) => m.PracticePage),
);
const TopicPage = lazyPage(() => import('@/features/practice/TopicPage').then((m) => m.TopicPage));
const SessionPage = lazyPage(() =>
  import('@/features/practice/SessionPage').then((m) => m.SessionPage),
);
const LibraryPage = lazyPage(() =>
  import('@/features/library/LibraryPage').then((m) => m.LibraryPage),
);
const AtomPage = lazyPage(() => import('@/features/library/AtomPage').then((m) => m.AtomPage));

export const routes: RouteObject[] = [
  // The session player is full screen, without the navigation (spec §7.2).
  { path: 'session/:topicId', element: <SessionPage /> },
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'practice', element: <PracticePage /> },
      { path: 'practice/:topicId', element: <TopicPage /> },
      { path: 'review', element: <ReviewPage /> },
      { path: 'library', element: <LibraryPage /> },
      { path: 'library/:atomId', element: <AtomPage /> },
      { path: 'profile', element: <ProfilePage /> },
      {
        path: 'playground',
        element: <LazyPlaygroundPage />,
      },
      { path: 'content-preview', element: <LazyContentPreviewPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
