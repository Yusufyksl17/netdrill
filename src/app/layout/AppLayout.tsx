import { NavLink, Outlet } from 'react-router';
import { NAV_ITEMS } from '@/app/navigation';
import { cn } from '@/lib/utils';
import { OfflineBadge, UpdateToast } from './Pwa';

/**
 * App shell: sidebar on desktop, bottom tab bar on phone (spec §7.1).
 */
export function AppLayout() {
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r bg-surface md:flex">
        <div className="flex h-16 items-center gap-2 px-5">
          <img src="/favicon.svg" alt="" className="size-7" />
          <span className="text-lg font-semibold tracking-tight">NetDrill</span>
        </div>
        <div className="px-5 pb-2">
          <OfflineBadge />
        </div>
        <nav aria-label="Main" className="flex flex-col gap-1 px-3">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150',
                  isActive
                    ? 'bg-accent/15 text-accent'
                    : 'text-muted hover:bg-border/50 hover:text-text',
                )
              }
            >
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-2 border-b px-4 md:hidden">
          <img src="/favicon.svg" alt="" className="size-6" />
          <span className="font-semibold tracking-tight">NetDrill</span>
          <span className="ml-auto">
            <OfflineBadge />
          </span>
        </header>

        <main
          id="main"
          className="mx-auto w-full max-w-4xl flex-1 px-4 pt-6 pb-24 md:px-8 md:pb-10"
        >
          <Outlet />
        </main>
      </div>

      <UpdateToast />

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-1 py-2 text-xs font-medium',
                isActive ? 'text-accent' : 'text-muted',
              )
            }
          >
            <Icon className="size-5" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
