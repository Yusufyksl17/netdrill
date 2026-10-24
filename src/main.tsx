import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import '@/styles/globals.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Before the router: a sign-in link's hash is taken out of the URL first.
import '@/app/authLink';
import { installChunkReload } from '@/app/chunkReload';
import { installPwa } from '@/app/pwa';
import { AppRouter } from '@/app/router';

installChunkReload();
installPwa();
// Signed-in learners sync in the background; guests never load the sync code's library.
void import('@/data/account').then((m) => m.initAccount());

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <AppRouter />
  </StrictMode>,
);
