import { FREE_WALLET_LIMIT, PRO_PRICE_PHP } from '@/types/ledger';

export default function App() {
  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <main id="main-content" className="mx-auto max-w-3xl px-4 py-12">
        <header className="space-y-2">
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            Barya
          </h1>
          <p className="text-base text-[var(--text-secondary)]">
            Offline-first natural-language money, budget, and utang companion.
          </p>
        </header>
        <section className="barya-card mt-6 p-6">
          <p className="text-sm text-[var(--text-secondary)]">
            Scaffold verified. Free core includes up to{' '}
            <span className="font-money font-semibold text-[var(--text-primary)]">
              {FREE_WALLET_LIMIT}
            </span>{' '}
            wallets, with one-time Pro lifetime unlock at{' '}
            <span className="font-money font-semibold text-[var(--accent-clay-text)]">
              ₱{PRO_PRICE_PHP}
            </span>
            .
          </p>
        </section>
      </main>
    </div>
  );
}
