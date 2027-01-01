import { useMemo, useState, type FormEvent, type MouseEvent } from 'react';
import { Check, CornerDownLeft, Lock, Moon, Sun } from 'lucide-react';
import {
  CATEGORY_META,
  FREE_WALLET_LIMIT,
  type AppTab,
  type LandingPageProps,
  type ParsedEntry,
  type PipitMood,
  type TransactionKind,
} from '@/types/ledger';
import { PipitMascot, PipitWordmarkIcon } from '@/components/mascot/PipitMascot';
import { formatCurrency, formatProPrice } from '@/components/layout/formatCurrency';
import { sanitizeCheckoutUrl } from '@/engine/security';

const SAMPLE_LINES = [
  'Jollibee lunch 245 gcash',
  'sweldo 28k bpi',
  'utang ni Mark 500 dinner',
] as const;

const KIND_LABELS: Record<TransactionKind, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  utang_lent: 'Utang (Owed to me)',
  utang_borrowed: 'Utang (I owe)',
  utang_settlement: 'Utang settled',
};

const EDITORIAL_PILLARS = [
  {
    title: 'One honest daily number',
    body: 'Open straight to Safe to Spend Today, calculated from your monthly budget, unpaid bills, and remaining days with every peso shown in plain math.',
  },
  {
    title: 'Ask your own ledger',
    body: 'Type questions like "How much did I spend on coffee?" or "Can I afford 3500?" and read instant local answers citing your exact transactions.',
  },
  {
    title: 'Utang tracked without awkwardness',
    body: 'Log who owes you and who you owe, copy a polite Taglish or English reminder, and settle balances into any wallet in one tap.',
  },
] as const;

const PRIVACY_FACTS = [
  'All entries stay inside your browser localStorage with zero account signup.',
  'Zero bank logins, zero tracking pixels, and zero remote servers reading your spending.',
  'Privacy Shield starts turned on for every 9:16 story card so exact amounts stay hidden until you choose to show them.',
  'Export your complete history as CSV or a restorable JSON backup anytime with Barya Pro.',
] as const;

const FREE_FEATURES = [
  'Unlimited Taglish, English, and voice logging',
  'Safe to Spend Today with full math breakdown and Ask Barya Q&A',
  `Up to ${FREE_WALLET_LIMIT} active wallets, full utang ledger, and polite reminders`,
  'Recurring bills, 30-day cashflow runway, and 2 story card themes',
] as const;

const PRO_ONLY_FEATURES = [
  `Unlimited active wallets beyond ${FREE_WALLET_LIMIT}`,
  'CSV spreadsheet export plus full JSON backup and restore',
  '90-day cashflow runway across paydays, bills, and utang',
  'Bamboo Jade and Brass Ledger 9:16 story card themes',
] as const;

function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

function derivePreviewMood(parsed: ParsedEntry, sampleDailyBase: number): {
  mood: PipitMood;
  caption: string;
} {
  if (parsed.amount === null) {
    return {
      mood: 'calm',
      caption: 'Add an amount to preview your daily pace.',
    };
  }
  if (parsed.kind === 'income') {
    return {
      mood: 'celebrating',
      caption: 'Inflow logged straight into your wallet.',
    };
  }
  if (parsed.kind === 'utang_lent' || parsed.kind === 'utang_borrowed') {
    return {
      mood: 'cheering',
      caption: 'Utang tracked with one-tap settlement.',
    };
  }
  if (parsed.kind === 'expense') {
    const remaining = sampleDailyBase - parsed.amount;
    if (remaining < 0 || parsed.amount >= sampleDailyBase * 0.8) {
      return {
        mood: 'cautious',
        caption: 'Tight pace on this sample daily allowance.',
      };
    }
    return {
      mood: 'calm',
      caption: 'Comfortable room left for today.',
    };
  }
  return {
    mood: 'calm',
    caption: 'Wallet transfer keeps daily budget steady.',
  };
}

export function LandingPage({
  onOpenApp,
  onCommitHeroEntry,
  currency,
  onCurrencyChange,
  theme,
  onToggleTheme,
  isPro,
  onToggleProPreview,
  allowLocalProPreview = true,
  checkoutUrl,
  sampleWallets,
  parseEntry,
}: LandingPageProps) {
  const [draftInput, setDraftInput] = useState<string>(SAMPLE_LINES[0]);
  const [submitError, setSubmitError] = useState<string>('');

  const parsed = useMemo(() => parseEntry(draftInput), [draftInput, parseEntry]);

  const sampleDailyBase = currency === 'USD' ? 45 : 850;
  const liveImpact =
    parsed.amount !== null && parsed.kind === 'expense' ? -parsed.amount : 0;
  const liveSafeAfterEntry = Math.max(0, sampleDailyBase + liveImpact);

  const previewMood = useMemo(
    () => derivePreviewMood(parsed, sampleDailyBase),
    [parsed, sampleDailyBase],
  );

  const matchedWalletName = useMemo(() => {
    const wallet = sampleWallets.find((w) => w.id === parsed.walletId);
    if (wallet) {
      return wallet.name;
    }
    return sampleWallets[0]?.name ?? 'Cash';
  }, [sampleWallets, parsed.walletId]);

  const matchedToWalletName = useMemo(() => {
    if (!parsed.toWalletId) {
      return undefined;
    }
    return sampleWallets.find((w) => w.id === parsed.toWalletId)?.name;
  }, [sampleWallets, parsed.toWalletId]);

  const handleOpenAppLink = (tab: AppTab) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (isPlainLeftClick(event)) {
      event.preventDefault();
      onOpenApp(tab);
    }
  };

  const handleHeroSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (parsed.amount === null || parsed.amount <= 0) {
      setSubmitError('Add a positive amount like 245 or 1.5k to save this entry.');
      return;
    }
    setSubmitError('');
    onCommitHeroEntry(parsed);
  };

  const safeCheckoutUrl = sanitizeCheckoutUrl(checkoutUrl);
  const proPriceLabel = formatProPrice(currency);

  return (
    <div
      className="min-h-dvh w-full overflow-x-clip"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <a href="#landing-main" className="skip-link">
        Skip to main content
      </a>

      {/* Editorial top navigation */}
      <header
        className="border-b"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a
            href="#/"
            className="inline-flex min-h-11 items-center gap-3 no-underline"
            style={{ color: 'var(--text-primary)' }}
          >
            <PipitWordmarkIcon />
            <span className="font-display text-2xl font-bold tracking-tight">Barya</span>
          </a>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Display currency"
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

            <a
              href="#/app/today"
              onClick={handleOpenAppLink('today')}
              className="barya-btn-primary inline-flex items-center justify-center px-4 text-sm no-underline"
            >
              Open App Free
            </a>
          </div>
        </div>
      </header>

      <main id="landing-main">
        {/* Hero section — designed to fit cleanly above the fold at 1280x800 */}
        <section className="mx-auto w-full max-w-5xl px-4 pb-12 pt-8 sm:px-6 lg:pb-14 lg:pt-10">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.28fr)_minmax(0,0.82fr)] lg:items-start lg:gap-10">
            {/* Left column: headline, plain value prop, live interactive Try-It workspace */}
            <div className="flex min-w-0 flex-col gap-5">
              <div className="flex flex-col gap-3">
                <h1
                  className="font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Log money in one line.
                  <br />
                  Know what is safe today.
                </h1>
                <p
                  className="max-w-xl text-base leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Type or speak Taglish and English expenses, inspect what is left for today, and
                  settle utang offline on your device.
                </p>
              </div>

              {/* Live Try-It Card (single container level, hairline internal dividers) */}
              <form onSubmit={handleHeroSubmit} className="barya-card p-5" noValidate>
                <div className="flex flex-col gap-3">
                  <label
                    htmlFor="hero-try-input"
                    className="text-sm font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Try a live line right here
                  </label>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="hero-try-input"
                      type="text"
                      maxLength={300}
                      value={draftInput}
                      onChange={(event) => {
                        setDraftInput(event.target.value);
                        if (submitError) {
                          setSubmitError('');
                        }
                      }}
                      placeholder="Jollibee lunch 245 gcash"
                      autoComplete="off"
                      className="min-h-11 w-full flex-1 rounded-[var(--radius-md)] border px-4 py-2 text-base"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: submitError
                          ? 'var(--accent-danger)'
                          : 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="submit"
                      className="barya-btn-primary inline-flex shrink-0 items-center justify-center gap-2 px-5 text-sm"
                    >
                      <CornerDownLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                      <span>Save and Open in App</span>
                    </button>
                  </div>

                  {submitError ? (
                    <p
                      role="alert"
                      className="text-sm font-medium"
                      style={{ color: 'var(--accent-danger-text)' }}
                    >
                      {submitError}
                    </p>
                  ) : null}

                  {/* Sample quick-fill chips */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      Examples
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {SAMPLE_LINES.map((example) => {
                        const active = draftInput.trim() === example;
                        return (
                          <button
                            key={example}
                            type="button"
                            onClick={() => {
                              setDraftInput(example);
                              setSubmitError('');
                            }}
                            className="min-h-11 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors"
                            style={
                              active
                                ? {
                                    backgroundColor: 'var(--accent-clay-soft)',
                                    borderColor: 'var(--accent-clay)',
                                    color: 'var(--accent-clay-text)',
                                  }
                                : {
                                    backgroundColor: 'var(--bg-subtle)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-secondary)',
                                  }
                            }
                          >
                            {example}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Live Parsed Preview Strip */}
                <div
                  className="mt-4 border-t pt-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                  aria-live="polite"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Parsed locally in real time
                    </span>
                    <span
                      className="rounded-full px-3 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {KIND_LABELS[parsed.kind]}
                    </span>
                  </div>

                  <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                    <div>
                      <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Amount
                      </dt>
                      <dd
                        className="font-money m-0 mt-0.5 text-base font-semibold"
                        style={{
                          color:
                            parsed.amount === null
                              ? 'var(--accent-brass-text)'
                              : parsed.kind === 'income'
                                ? 'var(--accent-jade-text)'
                                : 'var(--text-primary)',
                        }}
                      >
                        {parsed.amount === null
                          ? 'Missing'
                          : formatCurrency(parsed.amount, currency)}
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Category
                      </dt>
                      <dd
                        className="m-0 mt-0.5 text-sm font-medium"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {CATEGORY_META[parsed.category].shortLabel}
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Wallet
                      </dt>
                      <dd
                        className="m-0 mt-0.5 text-sm font-medium"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {matchedToWalletName
                          ? `${matchedWalletName} to ${matchedToWalletName}`
                          : matchedWalletName}
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {parsed.counterparty ? 'Person' : 'Date'}
                      </dt>
                      <dd
                        className="font-money m-0 mt-0.5 text-sm font-medium"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {parsed.counterparty ?? parsed.date}
                      </dd>
                    </div>
                  </dl>

                  {parsed.warnings.length > 0 ? (
                    <p
                      className="mt-3 text-xs font-medium"
                      style={{ color: 'var(--accent-brass-text)' }}
                    >
                      {parsed.warnings[0]}
                    </p>
                  ) : null}
                </div>
              </form>

              {/* Secondary direct link */}
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#/app/today"
                  onClick={handleOpenAppLink('today')}
                  className="barya-btn-secondary inline-flex items-center justify-center px-5 text-sm no-underline"
                >
                  Explore Sample Month
                </a>
                <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  Works offline right in your browser.
                </span>
              </div>
            </div>

            {/* Right column: Pipit mascot + live Safe-to-Spend sample desk */}
            <aside
              aria-label="Live Safe to Spend sample preview"
              className="barya-card flex flex-col gap-5 p-6"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Live daily sample
                  </p>
                  <p
                    className="font-display mt-1 text-lg font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Safe to Spend Today
                  </p>
                </div>
                <PipitMascot mood={previewMood.mood} size="md" />
              </div>

              <div>
                <p
                  className="font-money text-4xl font-semibold tracking-tight"
                  style={{
                    color:
                      previewMood.mood === 'cautious'
                        ? 'var(--accent-brass-text)'
                        : 'var(--text-primary)',
                  }}
                >
                  {formatCurrency(liveSafeAfterEntry, currency)}
                </p>
                <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {previewMood.caption}
                </p>
              </div>

              <dl
                className="m-0 flex flex-col gap-2 border-t pt-4 text-sm"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-3">
                  <dt style={{ color: 'var(--text-secondary)' }}>Sample daily allowance</dt>
                  <dd className="font-money m-0 font-medium" style={{ color: 'var(--text-primary)' }}>
                    {formatCurrency(sampleDailyBase, currency)}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt style={{ color: 'var(--text-secondary)' }}>Your typed line</dt>
                  <dd
                    className="font-money m-0 font-medium"
                    style={{
                      color:
                        parsed.kind === 'income'
                          ? 'var(--accent-jade-text)'
                          : parsed.kind === 'expense' && parsed.amount !== null
                            ? 'var(--accent-clay-text)'
                            : 'var(--text-muted)',
                    }}
                  >
                    {parsed.amount === null
                      ? 'Waiting for amount'
                      : parsed.kind === 'expense'
                        ? formatCurrency(-parsed.amount, currency)
                        : parsed.kind === 'income'
                          ? formatCurrency(parsed.amount, currency, { signed: true })
                          : formatCurrency(parsed.amount, currency)}
                  </dd>
                </div>

                <div
                  className="flex items-center justify-between gap-3 border-t pt-2 font-semibold"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <dt style={{ color: 'var(--text-primary)' }}>Left for today</dt>
                  <dd className="font-money m-0" style={{ color: 'var(--text-primary)' }}>
                    {formatCurrency(liveSafeAfterEntry, currency)}
                  </dd>
                </div>
              </dl>
            </aside>
          </div>
        </section>

        {/* Section 2: Why Barya skips bloated dashboards */}
        <section
          className="border-t py-12"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
            <h2
              className="font-display max-w-2xl text-2xl font-semibold sm:text-3xl"
              style={{ color: 'var(--text-primary)' }}
            >
              Built for quick daily checks, not passive charts
            </h2>

            <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">
              {EDITORIAL_PILLARS.map((pillar) => (
                <div
                  key={pillar.title}
                  className="border-t pt-4"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <h3
                    className="font-display text-lg font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {pillar.title}
                  </h3>
                  <p
                    className="mt-2 text-sm leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {pillar.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: On-device Privacy Pledge */}
        <section
          className="border-t py-12"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-subtle)',
          }}
        >
          <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
            <div>
              <h2
                className="font-display text-2xl font-semibold sm:text-3xl"
                style={{ color: 'var(--text-primary)' }}
              >
                Your money stays on your device
              </h2>
              <p
                className="mt-3 text-base leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                Every calculation runs locally in your browser. Barya works on the jeep, on
                airplane mode, or on slow mobile data.
              </p>
            </div>

            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {PRIVACY_FACTS.map((fact) => (
                <li
                  key={fact}
                  className="flex items-start gap-3 text-sm leading-relaxed"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Check
                    size={18}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0"
                    style={{ color: 'var(--accent-jade-text)' }}
                  />
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section 4: Transparent One-Time Pricing */}
        <section
          id="pricing"
          className="border-t py-12"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
            <h2
              className="font-display text-2xl font-semibold sm:text-3xl"
              style={{ color: 'var(--text-primary)' }}
            >
              Free core forever. One-time Pro if you want more.
            </h2>
            <p className="mt-2 max-w-xl text-base" style={{ color: 'var(--text-secondary)' }}>
              No recurring monthly fees. Start with the full daily ledger and pay once only if you
              need extra wallets, backups, or a 90-day forecast.
            </p>

            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* Free Core */}
              <div className="barya-card flex flex-col justify-between gap-6 p-6">
                <div>
                  <h3
                    className="font-display text-xl font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Free Core
                  </h3>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span
                      className="font-money text-4xl font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatCurrency(0, currency)}
                    </span>
                    <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
                      forever
                    </span>
                  </div>

                  <ul className="m-0 mt-5 flex list-none flex-col gap-3 p-0">
                    {FREE_FEATURES.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-3 text-sm leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Check
                          size={18}
                          strokeWidth={1.75}
                          aria-hidden="true"
                          className="mt-0.5 shrink-0"
                          style={{ color: 'var(--accent-jade-text)' }}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href="#/app/today"
                  onClick={handleOpenAppLink('today')}
                  className="barya-btn-secondary inline-flex w-full items-center justify-center px-5 text-sm no-underline"
                >
                  Open App Free
                </a>
              </div>

              {/* Barya Pro */}
              <div
                className="barya-card flex flex-col justify-between gap-6 p-6"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3
                      className="font-display text-xl font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Barya Pro
                    </h3>
                    {isPro ? (
                      <span
                        className="rounded-full px-3 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-jade-soft)',
                          color: 'var(--accent-jade-text)',
                        }}
                      >
                        Active on this device
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-baseline gap-2">
                    <span
                      className="font-money text-4xl font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {proPriceLabel}
                    </span>
                    <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
                      one-time lifetime unlock
                    </span>
                  </div>

                  <p className="mt-4 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                    Everything in Free Core, plus:
                  </p>

                  <ul className="m-0 mt-3 flex list-none flex-col gap-3 p-0">
                    {PRO_ONLY_FEATURES.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-3 text-sm leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Check
                          size={18}
                          strokeWidth={1.75}
                          aria-hidden="true"
                          className="mt-0.5 shrink-0"
                          style={{ color: 'var(--accent-clay-text)' }}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-3">
                  {safeCheckoutUrl ? (
                    <a
                      href={safeCheckoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="barya-btn-primary inline-flex w-full items-center justify-center gap-2 px-5 text-sm no-underline"
                    >
                      <Lock size={16} strokeWidth={1.75} aria-hidden="true" />
                      <span>Unlock Barya Pro ({proPriceLabel})</span>
                    </a>
                  ) : (
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      Online checkout will open once payment is connected by the app owner. Try
                      every Pro feature locally below.
                    </p>
                  )}

                  {allowLocalProPreview ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isPro}
                      onClick={() => onToggleProPreview(!isPro)}
                      className={`${
                        safeCheckoutUrl ? 'barya-btn-secondary' : 'barya-btn-primary'
                      } inline-flex w-full items-center justify-center gap-2 px-5 text-sm`}
                    >
                      <span>
                        {isPro ? 'Disable Local Pro Preview' : 'Preview Pro Unlock (Local)'}
                      </span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal editorial footer */}
      <footer
        className="border-t py-8"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <PipitWordmarkIcon className="h-6 w-6" />
            <span className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              Barya
            </span>
            <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
              Offline-first money, budget, and utang companion.
            </span>
          </div>

          <div className="flex items-center gap-4">
            <a
              href="#/app/today"
              onClick={handleOpenAppLink('today')}
              className="inline-flex min-h-11 items-center text-sm font-medium no-underline"
              style={{ color: 'var(--accent-clay-text)' }}
            >
              Open App
            </a>
            <a
              href="#/app/settings"
              onClick={handleOpenAppLink('settings')}
              className="inline-flex min-h-11 items-center text-sm font-medium no-underline"
              style={{ color: 'var(--text-secondary)' }}
            >
              Settings
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
