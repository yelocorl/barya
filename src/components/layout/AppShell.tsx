import type { MouseEvent } from 'react';
import {
  CalendarClock,
  Check,
  Coins,
  HandCoins,
  Lock,
  Moon,
  Share2,
  SlidersHorizontal,
  Sun,
  Wallet,
} from 'lucide-react';
import type { AppShellProps, AppTab } from '@/types/ledger';
import { PipitWordmarkIcon } from '@/components/mascot/PipitMascot';

interface NavItem {
  id: AppTab;
  label: string;
  href: string;
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'today', label: 'Today', href: '#/app/today' },
  { id: 'wallets', label: 'Wallets', href: '#/app/wallets' },
  { id: 'utang', label: 'Utang', href: '#/app/utang' },
  { id: 'bills', label: 'Bills', href: '#/app/bills' },
  { id: 'settings', label: 'Settings', href: '#/app/settings' },
];

function renderTabIcon(tab: AppTab, size = 19) {
  switch (tab) {
    case 'today':
      return <Coins size={size} strokeWidth={1.75} aria-hidden="true" />;
    case 'wallets':
      return <Wallet size={size} strokeWidth={1.75} aria-hidden="true" />;
    case 'utang':
      return <HandCoins size={size} strokeWidth={1.75} aria-hidden="true" />;
    case 'bills':
      return <CalendarClock size={size} strokeWidth={1.75} aria-hidden="true" />;
    case 'settings':
      return <SlidersHorizontal size={size} strokeWidth={1.75} aria-hidden="true" />;
  }
}

function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

export function AppShell({
  activeTab,
  onSelectTab,
  onGoLanding,
  theme,
  onToggleTheme,
  currency,
  onCurrencyChange,
  isPro,
  onOpenUpgrade,
  onOpenShareCard,
  openUtangCount,
  unpaidBillsCount,
  children,
}: AppShellProps) {
  const getTabCount = (tab: AppTab): number => {
    if (tab === 'utang') {
      return openUtangCount;
    }
    if (tab === 'bills') {
      return unpaidBillsCount;
    }
    return 0;
  };

  const handleTabClick = (tab: AppTab) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (isPlainLeftClick(event)) {
      event.preventDefault();
      onSelectTab(tab);
    }
  };

  const handleLandingClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isPlainLeftClick(event)) {
      event.preventDefault();
      onGoLanding();
    }
  };

  return (
    <div
      className="min-h-dvh w-full overflow-x-clip lg:grid lg:grid-cols-[240px_minmax(0,1fr)]"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop left rail */}
      <aside
        className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-between lg:border-r lg:px-4 lg:py-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-col gap-6">
          {/* Wordmark */}
          <a
            href="#/"
            onClick={handleLandingClick}
            className="inline-flex min-h-11 items-center gap-3 rounded-[var(--radius-md)] px-2 no-underline hover:bg-[var(--bg-subtle)] focus-visible:bg-[var(--bg-subtle)]"
            style={{ color: 'var(--text-primary)' }}
          >
            <PipitWordmarkIcon />
            <span className="font-display text-2xl font-bold tracking-tight">Barya</span>
          </a>

          {/* Primary nav */}
          <nav aria-label="Primary navigation" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              const count = getTabCount(item.id);

              return (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={handleTabClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-11 items-center justify-between gap-3 rounded-[var(--radius-md)] px-3 text-sm no-underline transition-colors ${
                    isActive
                      ? ''
                      : 'hover:bg-[var(--bg-subtle)] focus-visible:bg-[var(--bg-subtle)]'
                  }`}
                  style={
                    isActive
                      ? {
                          backgroundColor: 'var(--accent-clay-soft)',
                          color: 'var(--accent-clay-text)',
                          fontWeight: 600,
                        }
                      : {
                          color: 'var(--text-secondary)',
                          fontWeight: 500,
                        }
                  }
                >
                  <span className="flex items-center gap-3">
                    {renderTabIcon(item.id)}
                    <span>{item.label}</span>
                  </span>
                  {count > 0 ? (
                    <span
                      className="font-money inline-flex min-w-6 items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold"
                      style={{
                        backgroundColor: isActive
                          ? 'var(--bg-surface)'
                          : 'var(--bg-subtle)',
                        color: isActive
                          ? 'var(--accent-clay-text)'
                          : 'var(--text-primary)',
                      }}
                      aria-label={`${count} open`}
                    >
                      {count}
                    </span>
                  ) : null}
                </a>
              );
            })}
          </nav>
        </div>

        {/* Bottom utility stack */}
        <div
          className="flex flex-col gap-2 border-t pt-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onOpenShareCard}
            className="barya-btn-secondary inline-flex w-full items-center justify-start gap-3 px-3 text-sm"
          >
            <Share2 size={17} strokeWidth={1.75} aria-hidden="true" />
            <span>Share Vibe Card</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenUpgrade()}
            className="inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-[var(--radius-md)] border px-3 text-sm font-semibold transition-colors"
            style={
              isPro
                ? {
                    backgroundColor: 'var(--accent-jade-soft)',
                    borderColor: 'var(--accent-jade)',
                    color: 'var(--accent-jade-text)',
                  }
                : {
                    backgroundColor: 'var(--accent-brass-soft)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--accent-brass-text)',
                  }
            }
          >
            <span className="flex items-center gap-2">
              {isPro ? (
                <Check size={16} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Lock size={16} strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{isPro ? 'Pro Active' : 'Barya Pro'}</span>
            </span>
            {!isPro ? <span className="font-money text-xs">One-time</span> : null}
          </button>

          {/* Currency & Theme row */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div
              role="group"
              aria-label="Currency preference"
              className="inline-flex rounded-[var(--radius-md)] border p-1"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {(['PHP', 'USD'] as const).map((code) => {
                const selected = currency === code;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onCurrencyChange(code)}
                    className="min-h-11 rounded-[var(--radius-sm)] px-3 text-xs font-semibold transition-colors"
                    style={
                      selected
                        ? {
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-primary)',
                          }
                        : {
                            backgroundColor: 'transparent',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    {code}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light paper theme' : 'Switch to dark ink theme'}
              className="barya-btn-secondary inline-flex min-h-11 min-w-11 items-center justify-center"
            >
              {theme === 'dark' ? (
                <Sun size={18} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon size={18} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>

          <a
            href="#/"
            onClick={handleLandingClick}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] px-2 text-xs font-medium no-underline hover:bg-[var(--bg-subtle)] focus-visible:bg-[var(--bg-subtle)]"
            style={{ color: 'var(--text-muted)' }}
          >
            About Barya
          </a>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-col">
        {/* Mobile sticky top header */}
        <header
          className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b px-4 py-1.5 lg:hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <a
            href="#/"
            onClick={handleLandingClick}
            className="inline-flex min-h-11 items-center gap-2 no-underline"
            style={{ color: 'var(--text-primary)' }}
          >
            <PipitWordmarkIcon className="h-7 w-7" />
            <span className="font-display text-xl font-bold tracking-tight">Barya</span>
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenShareCard}
              aria-label="Open Share Vibe Card studio"
              className="barya-btn-secondary inline-flex min-h-11 min-w-11 items-center justify-center"
            >
              <Share2 size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light paper theme' : 'Switch to dark ink theme'}
              className="barya-btn-secondary inline-flex min-h-11 min-w-11 items-center justify-center"
            >
              {theme === 'dark' ? (
                <Sun size={18} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon size={18} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenUpgrade()}
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border px-3 text-xs font-semibold transition-colors"
              style={
                isPro
                  ? {
                      backgroundColor: 'var(--accent-jade-soft)',
                      borderColor: 'var(--accent-jade)',
                      color: 'var(--accent-jade-text)',
                    }
                  : {
                      backgroundColor: 'var(--accent-brass-soft)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--accent-brass-text)',
                    }
              }
            >
              {isPro ? (
                <Check size={14} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{isPro ? 'Pro' : 'Upgrade'}</span>
            </button>
          </div>
        </header>

        {/* Page workspace */}
        <main id="main-content" className="min-w-0 flex-1 pb-24 lg:pb-12">
          <div className="mx-auto w-full max-w-6xl px-4 py-2.5 sm:px-6 md:py-5 lg:px-8 lg:py-8">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile fixed bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] lg:hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const count = getTabCount(item.id);

            return (
              <a
                key={item.id}
                href={item.href}
                onClick={handleTabClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className="relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-xs no-underline transition-colors"
                style={{
                  color: isActive ? 'var(--accent-clay-text)' : 'var(--text-muted)',
                  backgroundColor: isActive ? 'var(--accent-clay-soft)' : 'transparent',
                  fontWeight: isActive ? 600 : 500,
                }}
              >
                <span className="relative inline-flex items-center justify-center">
                  {renderTabIcon(item.id, 20)}
                  {count > 0 ? (
                    <span
                      className="font-money absolute -right-3 -top-1 inline-flex min-w-5 items-center justify-center rounded-full px-1 text-xs font-semibold leading-4"
                      style={{
                        backgroundColor: 'var(--btn-primary-bg)',
                        color: 'var(--btn-primary-text)',
                      }}
                    >
                      {count}
                    </span>
                  ) : null}
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
