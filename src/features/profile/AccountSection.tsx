import {
  ChevronRight,
  CloudUpload,
  Download,
  LogOut,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { isIos, isStandalone } from '@/app/pwa';
import { Button } from '@/components/ui/button';
import {
  deleteAccount,
  initAccount,
  sendCode,
  signOut,
  syncNow,
  useAccount,
  verifyCode,
} from '@/data/account';
import { downloadExport, eraseDevice, importData } from '@/data/export';

const input = 'h-10 w-full max-w-xs rounded-lg border bg-surface px-3 text-sm';

/** Profile → Account and sync, and Your data (spec §7.1, §8.5). */
export function AccountSection() {
  const account = useAccount();
  useEffect(initAccount, []);

  return (
    <>
      <section aria-label="Account and sync" className="space-y-3">
        {!account.configured ? (
          <p className="text-sm text-muted">Sign-in is not set up yet.</p>
        ) : account.loading && !account.email ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : account.email ? (
          <SignedIn />
        ) : (
          <SignIn />
        )}
      </section>
      <DataSection signedIn={account.email !== undefined} />
    </>
  );
}

function SignIn() {
  const account = useAccount();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function send(e: FormEvent) {
    e.preventDefault();
    void act(async () => {
      await sendCode(email);
      setSentTo(email.trim());
      setCode('');
    });
  }

  function verify(e: FormEvent) {
    e.preventDefault();
    void act(() => verifyCode(sentTo!, code));
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Sign in to keep your progress on phone and PC. No password: we send you an email.
      </p>
      {/* The email link opens in Safari, which keeps its own storage apart from an installed
          app on iPhone (D-P8-02). */}
      {isStandalone() && isIos() && (
        <p className="text-sm text-warning">
          On iPhone the installed app can't open the email's link. Sign in on netdrill.vercel.app in
          Safari to sync there; this app keeps your progress on this phone.
        </p>
      )}
      {sentTo === undefined ? (
        <form onSubmit={send} className="flex flex-wrap gap-2">
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            aria-label="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={input}
          />
          <Button type="submit" disabled={busy || email.trim() === ''}>
            Send sign-in email
          </Button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-2">
          <p className="text-sm">
            We sent an email to <strong>{sentTo}</strong> (it can take a minute). Open its{' '}
            <strong>Sign in</strong> link on this device, or type the code if the email has one.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              aria-label="Code from the email"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className={`${input} max-w-40 font-mono tracking-widest`}
            />
            <Button type="submit" disabled={busy || code.trim().length < 6}>
              Sign in
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSentTo(undefined);
                setError(undefined);
              }}
            >
              Use another email
            </Button>
          </div>
        </form>
      )}
      {(error ?? account.error) && (
        <p role="alert" className="text-sm text-danger">
          {error ?? account.error}
        </p>
      )}
      <p className="text-xs text-muted">
        <Link to="/privacy" className="underline">
          Privacy: what is stored and how to delete it
        </Link>
      </p>
    </div>
  );
}

function SignedIn() {
  const account = useAccount();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function remove() {
    setBusy(true);
    setError(undefined);
    try {
      await deleteAccount();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm">
        Signed in as <strong>{account.email}</strong>
      </p>
      <p className="text-sm text-muted" aria-live="polite">
        {account.syncing
          ? 'Syncing…'
          : account.lastSyncedAt
            ? `Synced ${ago(account.lastSyncedAt)}`
            : 'Not synced yet'}
      </p>
      {account.error && (
        <p role="alert" className="text-sm text-warning">
          {account.error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={account.syncing} onClick={() => void syncNow()}>
          <RefreshCw aria-hidden="true" /> Sync now
        </Button>
        <Button variant="outline" onClick={() => void signOut()}>
          <LogOut aria-hidden="true" /> Sign out
        </Button>
      </div>
      {!confirm ? (
        <Button variant="ghost" className="text-danger" onClick={() => setConfirm(true)}>
          <Trash2 aria-hidden="true" /> Delete account
        </Button>
      ) : (
        <div
          role="alertdialog"
          aria-label="Delete account"
          className="space-y-2 rounded-lg border border-danger p-3"
        >
          <p className="text-sm">
            This deletes your account and all progress saved on the server. It cannot be undone.
            Progress on this device stays.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              className="bg-danger text-white hover:bg-danger/90"
              disabled={busy}
              onClick={() => void remove()}
            >
              Delete for good
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setConfirm(false)}>
              Cancel
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function DataSection({ signedIn }: { signedIn: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string>();
  const [confirmErase, setConfirmErase] = useState(false);

  async function onFile(f: File | undefined) {
    if (!f) return;
    try {
      const { added, skipped } = await importData(await f.text());
      setMessage(
        `Imported ${added} answer${added === 1 ? '' : 's'}` +
          (skipped > 0 ? ` (${skipped} already here).` : '.') +
          (signedIn && added > 0 ? ' They sync to your account.' : ''),
      );
      if (signedIn && added > 0) void syncNow();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      if (file.current) file.current.value = '';
    }
  }

  return (
    <details className="group mt-4 border-t pt-3">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm text-muted [&::-webkit-details-marker]:hidden">
        Your data: download, import, erase
        <ChevronRight
          className="size-4 transition-transform group-open:rotate-90"
          aria-hidden="true"
        />
      </summary>
      <div className="mt-3 space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void downloadExport()}>
            <Download aria-hidden="true" /> Download my data
          </Button>
          <Button variant="outline" onClick={() => file.current?.click()}>
            <Upload aria-hidden="true" /> Import data
          </Button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            aria-label="NetDrill data file"
            className="hidden"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
        </div>
        {message && (
          <p role="status" className="text-sm text-muted">
            {message}
          </p>
        )}
        {!signedIn &&
          (!confirmErase ? (
            <Button variant="ghost" className="text-danger" onClick={() => setConfirmErase(true)}>
              <Trash2 aria-hidden="true" /> Erase progress on this device
            </Button>
          ) : (
            <div
              role="alertdialog"
              aria-label="Erase progress"
              className="space-y-2 rounded-lg border border-danger p-3"
            >
              <p className="text-sm">
                All answers on this device are deleted. Download your data first if you want to keep
                a copy.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  className="bg-danger text-white hover:bg-danger/90"
                  onClick={() =>
                    void eraseDevice().then(() => {
                      setConfirmErase(false);
                      setMessage('Progress on this device was erased.');
                    })
                  }
                >
                  Erase
                </Button>
                <Button variant="outline" onClick={() => setConfirmErase(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ))}
        {!signedIn && (
          <p className="text-xs text-muted">
            <CloudUpload aria-hidden="true" className="mr-1 inline size-3.5" />
            Without an account, progress stays only in this browser.
          </p>
        )}
      </div>
    </details>
  );
}

function ago(iso: string, now: number = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString();
}
