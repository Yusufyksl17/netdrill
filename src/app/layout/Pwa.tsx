import { Download, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import {
  applyUpdate,
  dismissInstall,
  dismissUpdate,
  installDismissed,
  isIos,
  isStandalone,
  promptInstall,
  sessionsDone,
  usePwa,
} from '@/app/pwa';
import { Button } from '@/components/ui/button';

/** Header chip while the device is offline (spec §8.7). Practice keeps working. */
export function OfflineBadge() {
  const { online } = usePwa();
  if (online) return null;
  return (
    <span
      role="status"
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-muted"
    >
      <WifiOff className="size-3.5" aria-hidden="true" /> Offline
    </span>
  );
}

/** "New version available" toast; above the phone tab bar. */
export function UpdateToast() {
  const { needRefresh } = usePwa();
  if (!needRefresh) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border-2 bg-surface p-3 shadow-lg md:bottom-6"
    >
      <p className="min-w-0 flex-1 text-sm font-medium">New version available</p>
      <Button size="sm" onClick={applyUpdate}>
        <RefreshCw aria-hidden="true" /> Reload
      </Button>
      <Button size="icon" variant="ghost" aria-label="Later" onClick={dismissUpdate}>
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}

/**
 * Install card on Home after the second finished session (spec §8.7): the browser's prompt on
 * Android/desktop, a short explainer on iPhone/iPad.
 */
export function InstallCard() {
  const { installPrompt } = usePwa();
  const [hidden, setHidden] = useState(installDismissed);
  if (hidden || isStandalone() || sessionsDone() < 2) return null;
  const ios = isIos();
  if (!installPrompt && !ios) return null;

  const close = () => {
    dismissInstall();
    setHidden(true);
  };
  return (
    <div className="flex items-start gap-3 rounded-2xl border-2 bg-surface p-4">
      <img src="/pwa-192.png" alt="" className="size-10 rounded-lg" />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-semibold">Install NetDrill</p>
        {ios ? (
          <p className="text-sm text-muted">
            Tap <Share className="inline size-4 align-text-bottom" aria-label="Share" /> then{' '}
            <span className="font-medium text-text">Add to Home Screen</span>. It opens like an app
            and works offline.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted">Open it like an app. Practice works offline.</p>
            <Button size="sm" onClick={() => void promptInstall()}>
              <Download aria-hidden="true" /> Install
            </Button>
          </>
        )}
      </div>
      <Button size="icon" variant="ghost" aria-label="Not now" onClick={close}>
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
