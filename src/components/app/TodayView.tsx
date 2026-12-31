import { useId, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Pencil,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_META,
  type AppTab,
  type CategoryId,
  type HabitChip,
  type LedgerState,
  type NewTransactionInput,
  type ParsedEntry,
  type SafeToSpendBreakdown,
  type Transaction,
  type VibeSummary,
} from '@/types/ledger';
import { answerQuestion, SUGGESTED_QUESTIONS } from '@/engine/qaEngine';
import { formatMoney } from '@/engine/money';
import { PipitMascot } from '@/components/mascot/PipitMascot';
import { QuickLogBar } from '@/components/app/QuickLogBar';

export interface TodayViewProps {
  state: LedgerState;
  breakdown: SafeToSpendBreakdown;
  vibe: VibeSummary;
  habitChips: HabitChip[];
  onCommitEntry: (entry: ParsedEntry) => { ok: boolean; error?: string };
  onUpdateTransaction: (
    id: string,
    patch: Partial<NewTransactionInput>,
  ) => { ok: boolean; error?: string };
  onDeleteTransaction: (id: string) => { ok: boolean; error?: string };
  onOpenShareCard: () => void;
  onNavigateTab: (tab: AppTab) => void;
}

const CATEGORY_OPTIONS = Object.values(CATEGORY_META);

function getStatusPillStyle(status: SafeToSpendBreakdown['status']): {
  label: string;
  className: string;
} {
  if (status === 'over') {
    return {
      label: 'Over daily pace',
      className: 'bg-[var(--accent-danger-soft)] text-[var(--accent-danger-text)]',
    };
  }
  if (status === 'cautious') {
    return {
      label: 'Watch pace',
      className: 'bg-[var(--accent-brass-soft)] text-[var(--accent-brass-text)]',
    };
  }
  return {
    label: 'On pace',
    className: 'bg-[var(--accent-jade-soft)] text-[var(--accent-jade-text)]',
  };
}

function getSignedAmountPrefix(tx: Transaction): {
  signedAmount: number;
  toneClass: string;
} {
  if (tx.kind === 'income' || tx.kind === 'utang_borrowed') {
    return {
      signedAmount: tx.amount,
      toneClass: 'text-[var(--accent-jade-text)]',
    };
  }
  if (tx.kind === 'utang_settlement') {
    if (tx.settlementDirection === 'i_owe') {
      return {
        signedAmount: -tx.amount,
        toneClass: 'text-[var(--text-primary)]',
      };
    }
    return {
      signedAmount: tx.amount,
      toneClass: 'text-[var(--accent-jade-text)]',
    };
  }
  if (tx.kind === 'transfer') {
    return {
      signedAmount: tx.amount,
      toneClass: 'text-[var(--text-secondary)]',
    };
  }
  return {
    signedAmount: -tx.amount,
    toneClass: 'text-[var(--text-primary)]',
  };
}

export function TodayView({
  state,
  breakdown,
  vibe,
  habitChips,
  onCommitEntry,
  onUpdateTransaction,
  onDeleteTransaction,
  onOpenShareCard,
  onNavigateTab,
}: TodayViewProps) {
  const askInputId = useId();
  const { currency } = state.settings;

  const [questionInput, setQuestionInput] = useState('');
  const [activeQuestion, setActiveQuestion] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState<CategoryId>('food');
  const [editWalletId, setEditWalletId] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const walletMap = useMemo(
    () => new Map(state.wallets.map((w) => [w.id, w])),
    [state.wallets],
  );

  const activeWallets = useMemo(
    () => state.wallets.filter((w) => !w.archived),
    [state.wallets],
  );

  const qaAnswer = useMemo(() => {
    const trimmed = activeQuestion.trim();
    if (!trimmed) {
      return null;
    }
    return answerQuestion(trimmed, state);
  }, [activeQuestion, state]);

  const recentTransactions = useMemo(() => {
    return [...state.transactions]
      .sort((a, b) => {
        if (a.date !== b.date) {
          return b.date.localeCompare(a.date);
        }
        return b.createdAt.localeCompare(a.createdAt);
      })
      .slice(0, 12);
  }, [state.transactions]);

  const statusPill = getStatusPillStyle(breakdown.status);

  function handleAskSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = questionInput.trim();
    if (!trimmed) {
      return;
    }
    setActiveQuestion(trimmed);
  }

  function handleRunSuggestedQuestion(question: string) {
    setQuestionInput(question);
    setActiveQuestion(question);
  }

  function startEdit(tx: Transaction) {
    setEditingId(tx.id);
    setEditDesc(tx.description);
    setEditAmount(String(tx.amount));
    setEditCategory(tx.category);
    setEditWalletId(tx.walletId);
    setEditDate(tx.date);
    setEditError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditError(null);
  }

  function handleSaveEdit(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const parsedAmount = Number.parseFloat(editAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setEditError('Enter an amount greater than 0.');
      return;
    }
    const result = onUpdateTransaction(id, {
      description: editDesc.trim() || 'Entry',
      amount: parsedAmount,
      category: editCategory,
      walletId: editWalletId,
      date: editDate,
    });
    if (!result.ok) {
      setEditError(result.error ?? 'Could not update this entry.');
      return;
    }
    setEditingId(null);
    setEditError(null);
  }

  return (
    <div className="space-y-3 md:space-y-6">
      <QuickLogBar
        wallets={state.wallets}
        currency={currency}
        habitChips={habitChips}
        onCommit={onCommitEntry}
      />

      {/* Answer-First Hero: Safe to Spend Today */}
      <section aria-labelledby="safe-to-spend-heading" className="barya-card p-3.5 md:p-6">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2.5 sm:items-center md:gap-x-6 md:gap-y-3">
          <div className="min-w-0 space-y-1.5 md:space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1
                id="safe-to-spend-heading"
                className="font-display text-xl font-semibold text-[var(--text-primary)] md:text-2xl"
              >
                Safe to Spend Today
              </h1>
              <span
                className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-semibold md:py-1 ${statusPill.className}`}
              >
                {statusPill.label}
              </span>
            </div>

            <p className="font-money text-4xl font-semibold tracking-tight text-[var(--text-primary)] md:text-5xl">
              {formatMoney(breakdown.safeToSpendToday, currency)}
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-end md:row-span-2 md:w-52 md:items-center">
            <PipitMascot
              mood={vibe.mood}
              size="md"
              caption={vibe.moodCaption}
              showCoin={vibe.mood === 'celebrating'}
              className="[&_figcaption]:hidden [&_figcaption]:max-w-[13rem] md:[&_figcaption]:block [&_svg]:h-[56px] [&_svg]:w-[66px] md:[&_svg]:h-[76px] md:[&_svg]:w-[88px]"
            />
          </div>

          <div className="col-span-2 min-w-0 space-y-3 md:col-span-1">
            <p className="text-sm text-[var(--text-secondary)] md:hidden">
              {vibe.moodCaption}
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-secondary)]">
              <span>
                {breakdown.daysLeftInMonth === 1
                  ? '1 day left this month'
                  : `Across ${breakdown.daysLeftInMonth} days left this month`}
              </span>
              <span>
                Spent today:{' '}
                <strong className="font-money font-semibold text-[var(--text-primary)]">
                  {formatMoney(breakdown.spentToday, currency)}
                </strong>
              </span>
              <span>
                Remaining month:{' '}
                <strong className="font-money font-semibold text-[var(--text-primary)]">
                  {formatMoney(breakdown.remainingBudget, currency)}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-0.5">
              <button
                type="button"
                onClick={onOpenShareCard}
                className="barya-btn-secondary inline-flex items-center gap-2 whitespace-nowrap px-4 text-sm"
              >
                <Share2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Share Vibe Card</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                className="inline-flex min-h-11 items-center whitespace-nowrap rounded-[var(--radius-md)] px-3 text-sm font-medium text-[var(--accent-clay-text)] transition-colors hover:bg-[var(--bg-subtle)]"
              >
                Adjust monthly budget
              </button>
            </div>
          </div>
        </div>

        {/* Native expandable math breakdown */}
        <details className="group mt-4 border-t border-[var(--border-subtle)] pt-3 sm:mt-5 sm:pt-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-[var(--text-primary)]">
            <span>Show math breakdown</span>
            <ChevronDown
              className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </summary>

          <div className="mt-3 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-4">
            <dl className="divide-y divide-[var(--border-subtle)] text-sm">
              {breakdown.mathSteps.map((step) => {
                const formatted =
                  step.unit === 'days'
                    ? `${step.value} ${step.value === 1 ? 'day' : 'days'}`
                    : formatMoney(step.value, currency);
                const prefix = step.operator ? `${step.operator} ` : '';
                return (
                  <div
                    key={step.label}
                    className="flex items-center justify-between gap-4 py-2 first:pt-0 last:pb-0"
                  >
                    <dt className="text-[var(--text-secondary)]">{step.label}</dt>
                    <dd className="font-money font-medium text-[var(--text-primary)]">
                      {prefix}
                      {formatted}
                    </dd>
                  </div>
                );
              })}
            </dl>
            <p className="mt-3 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">
              Monthly budget committed: {breakdown.budgetUtilizationPct}% (includes{' '}
              <span className="font-money">{formatMoney(breakdown.unpaidBillsRemaining, currency)}</span>{' '}
              in unpaid bills this month).
            </p>
          </div>
        </details>
      </section>

      {/* Ask Barya Deterministic Q&A */}
      <section aria-labelledby="ask-barya-heading" className="barya-card p-5 sm:p-6">
        <div className="mb-3 space-y-1">
          <h2
            id="ask-barya-heading"
            className="font-display text-lg font-semibold text-[var(--text-primary)]"
          >
            Ask Barya
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Ask in English or Taglish. Every answer is computed directly from your local ledger.
          </p>
        </div>

        <form onSubmit={handleAskSubmit} className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor={askInputId} className="sr-only">
            Ask Barya a question about your spending, budget, wallets, or utang
          </label>
          <input
            id={askInputId}
            type="text"
            value={questionInput}
            onChange={(e) => setQuestionInput(e.target.value)}
            placeholder="How much did I spend on coffee this month?"
            className="min-h-11 flex-1 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          <button
            type="submit"
            className="barya-btn-primary inline-flex items-center justify-center gap-2 px-4 text-sm"
          >
            <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Ask Barya</span>
          </button>
        </form>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SUGGESTED_QUESTIONS.map((question) => (
            <button
              key={question}
              type="button"
              onClick={() => handleRunSuggestedQuestion(question)}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 text-left text-sm text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
            >
              {question}
            </button>
          ))}
        </div>

        {qaAnswer && (
          <div
            role="region"
            aria-label="Ask Barya answer"
            className="mt-4 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  {qaAnswer.headline}
                </h3>
                <p className="text-sm text-[var(--text-secondary)]">{qaAnswer.detail}</p>
              </div>
              <div className="flex items-center gap-2">
                {qaAnswer.metricValue && (
                  <div className="rounded-[var(--radius-sm)] bg-[var(--bg-surface)] px-3 py-1.5 text-right">
                    {qaAnswer.metricLabel && (
                      <p className="text-xs text-[var(--text-muted)]">{qaAnswer.metricLabel}</p>
                    )}
                    <p className="font-money text-sm font-semibold text-[var(--text-primary)]">
                      {qaAnswer.metricValue}
                    </p>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveQuestion('');
                    setQuestionInput('');
                  }}
                  aria-label="Clear answer"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>

            {qaAnswer.citations.length > 0 && (
              <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
                <p className="mb-2 text-xs font-medium text-[var(--text-muted)]">
                  Matched ledger records ({qaAnswer.citations.length})
                </p>
                <ul className="divide-y divide-[var(--border-subtle)] text-sm">
                  {qaAnswer.citations.map((citation) => (
                    <li
                      key={citation.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)]">{citation.label}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {citation.date}, {citation.meta}
                        </p>
                      </div>
                      <span className="font-money font-semibold text-[var(--text-primary)]">
                        {formatMoney(citation.amount, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {qaAnswer.suggestedFollowUps.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
                {qaAnswer.suggestedFollowUps.map((followUp) => (
                  <button
                    key={followUp}
                    type="button"
                    onClick={() => handleRunSuggestedQuestion(followUp)}
                    className="inline-flex min-h-11 items-center rounded-full bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--accent-clay-text)] transition-colors hover:bg-[var(--accent-clay-soft)]"
                  >
                    {followUp}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Recent Activity Feed */}
      <section aria-labelledby="recent-activity-heading" className="barya-card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="recent-activity-heading"
            className="font-display text-lg font-semibold text-[var(--text-primary)]"
          >
            Recent Activity
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('wallets')}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] px-3 text-sm font-medium text-[var(--accent-clay-text)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            Browse full ledger
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <p className="rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-4 text-sm text-[var(--text-secondary)]">
            No entries logged yet. Record your first expense, income, or utang to start tracking.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {recentTransactions.map((tx) => {
              const wallet = walletMap.get(tx.walletId);
              const toWallet = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
              const categoryLabel = CATEGORY_META[tx.category]?.shortLabel ?? tx.category;
              const { signedAmount, toneClass } = getSignedAmountPrefix(tx);
              const isEditing = editingId === tx.id;

              return (
                <li key={tx.id} className="py-3 first:pt-0 last:pb-0">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => handleSaveEdit(e, tx.id)}
                      className="space-y-3 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-3.5"
                    >
                      {editError && (
                        <p role="alert" className="text-sm text-[var(--accent-danger-text)]">
                          {editError}
                        </p>
                      )}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`edit-desc-${tx.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Description
                          </label>
                          <input
                            id={`edit-desc-${tx.id}`}
                            type="text"
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`edit-amount-${tx.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Amount
                          </label>
                          <input
                            id={`edit-amount-${tx.id}`}
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0.01"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`edit-cat-${tx.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Category
                          </label>
                          <select
                            id={`edit-cat-${tx.id}`}
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as CategoryId)}
                            className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                          >
                            {CATEGORY_OPTIONS.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`edit-wallet-${tx.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Wallet
                          </label>
                          <select
                            id={`edit-wallet-${tx.id}`}
                            value={editWalletId}
                            onChange={(e) => setEditWalletId(e.target.value)}
                            className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                          >
                            {activeWallets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div className="w-full sm:w-44">
                          <label
                            htmlFor={`edit-date-${tx.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Date
                          </label>
                          <input
                            id={`edit-date-${tx.id}`}
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="barya-btn-secondary px-3.5 text-sm"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="barya-btn-primary inline-flex items-center gap-1.5 px-4 text-sm"
                          >
                            <Check className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            <span>Save changes</span>
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-medium text-[var(--text-primary)]">
                          {tx.description}
                          {tx.counterparty &&
                          !tx.description
                            .toLowerCase()
                            .includes(tx.counterparty.toLowerCase())
                            ? ` (${tx.counterparty})`
                            : ''}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--text-muted)]">
                          <span>{categoryLabel}</span>
                          <span>
                            {tx.kind === 'transfer' && toWallet
                              ? `${wallet?.name ?? 'Wallet'} to ${toWallet.name}`
                              : (wallet?.name ?? 'Wallet')}
                          </span>
                          <span className="font-money">{tx.date}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 sm:gap-2">
                        <span className={`font-money text-sm font-semibold ${toneClass}`}>
                          {tx.kind === 'transfer'
                            ? formatMoney(tx.amount, currency)
                            : formatMoney(signedAmount, currency, { signed: true })}
                        </span>
                        <button
                          type="button"
                          onClick={() => startEdit(tx)}
                          aria-label={`Edit ${tx.description}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                        >
                          <Pencil className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          aria-label={`Delete ${tx.description}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--accent-danger-soft)] hover:text-[var(--accent-danger-text)]"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
