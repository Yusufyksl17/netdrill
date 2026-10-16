import type { RouteObject } from 'react-router';
import { AppLayout } from '@/app/layout/AppLayout';
import { NotFoundPage } from '@/app/NotFoundPage';
import { LazyContentPreviewPage } from '@/features/content-preview/LazyContentPreviewPage';
import { HomePage } from '@/features/home/HomePage';
import { LazyPlaygroundPage } from '@/features/playground/LazyPlaygroundPage';
import { LibraryPage } from '@/features/library/LibraryPage';
import { PracticePage } from '@/features/practice/PracticePage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { ReviewPage } from '@/features/review/ReviewPage';

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'practice', element: <PracticePage /> },
      { path: 'review', element: <ReviewPage /> },
      { path: 'library', element: <LibraryPage /> },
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
