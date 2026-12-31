import { useId, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  Lock,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  CATEGORY_META,
  FREE_RUNWAY_DAYS,
  PRO_RUNWAY_DAYS,
  type ActionResult,
  type BillFrequency,
  type CashflowRunway,
  type CategoryId,
  type LedgerState,
  type NewBillInput,
  type RecurringBill,
  type RunwayEvent,
  type Transaction,
} from '@/types/ledger';
import { formatMoney, getMonthKey } from '@/engine/money';

export interface BillsViewProps {
  state: LedgerState;
  runway: CashflowRunway;
  onAddBill: (input: NewBillInput) => ActionResult<RecurringBill>;
  onMarkBillPaid: (
    billId: string,
    walletId?: string,
    date?: string,
  ) => ActionResult<Transaction>;
  onToggleBillActive: (billId: string) => ActionResult;
  onDeleteBill: (billId: string) => ActionResult;
  onRequestUpgrade: (reason?: string) => void;
}

const EXPENSE_CATEGORIES = Object.values(CATEGORY_META).filter(
  (c) => c.kindHint === 'expense' || c.kindHint === 'both',
);

const FREQUENCY_LABELS: Record<BillFrequency, string> = {
  monthly: 'Monthly',
  biweekly: 'Every 2 weeks',
  weekly: 'Weekly',
};

function getEventKindLabel(kind: RunwayEvent['kind']): string {
  switch (kind) {
    case 'payday':
      return 'Payday';
    case 'bill':
      return 'Bill';
    default:
      return 'Utang due';
  }
}

export function BillsView({
  state,
  runway,
  onAddBill,
  onMarkBillPaid,
  onToggleBillActive,
  onDeleteBill,
  onRequestUpgrade,
}: BillsViewProps) {
  const formId = useId();
  const { currency, isPro } = state.settings;
  const currentMonthKey = useMemo(() => getMonthKey(new Date()), []);

  const activeWallets = useMemo(
    () => state.wallets.filter((w) => !w.archived),
    [state.wallets],
  );

  const walletMap = useMemo(
    () => new Map(state.wallets.map((w) => [w.id, w])),
    [state.wallets],
  );

  // Add Bill form state
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('15');
  const [frequency, setFrequency] = useState<BillFrequency>('monthly');
  const [category, setCategory] = useState<CategoryId>('bills');
  const [walletId, setWalletId] = useState(activeWallets[0]?.id ?? '');
  const [billError, setBillError] = useState<string | null>(null);
  const [billMessage, setBillMessage] = useState<string | null>(null);

  const effectiveWalletId = activeWallets.some((w) => w.id === walletId)
    ? walletId
    : (activeWallets[0]?.id ?? '');

  const visibleEvents = useMemo(
    () => (isPro ? runway.events : runway.events.filter((ev) => !ev.isProHorizon)),
    [runway.events, isPro],
  );

  const proLockedEventsCount = useMemo(
    () => runway.events.filter((ev) => ev.isProHorizon).length,
    [runway.events],
  );

  const windowStats = useMemo(() => {
    if (isPro) {
      return {
        lowestBalance: runway.lowestProjectedBalance,
        lowestDate: runway.lowestBalanceDate,
        endingBalance: runway.endingBalance,
      };
    }

    let lowestBalance = runway.startingLiquidBalance;
    let lowestDate = 'Today';
    for (const ev of visibleEvents) {
      if (ev.projectedBalance < lowestBalance) {
        lowestBalance = ev.projectedBalance;
        lowestDate = ev.date;
      }
    }
    const endingBalance =
      visibleEvents.length > 0
        ? visibleEvents[visibleEvents.length - 1].projectedBalance
        : runway.startingLiquidBalance;

    return { lowestBalance, lowestDate, endingBalance };
  }, [isPro, runway, visibleEvents]);

  const totalMonthlyActiveBills = useMemo(
    () =>
      state.bills
        .filter((b) => b.active)
        .reduce((sum, b) => sum + b.amount, 0),
    [state.bills],
  );

  function handleAddBillSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBillError(null);
    setBillMessage(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setBillError('Enter a bill name.');
      return;
    }

    const parsedAmount = Number.parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setBillError('Enter a bill amount greater than 0.');
      return;
    }

    const parsedDueDay = Number.parseInt(dueDay, 10);
    if (!Number.isFinite(parsedDueDay) || parsedDueDay < 1 || parsedDueDay > 31) {
      setBillError('Enter a due day between 1 and 31.');
      return;
    }

    if (!effectiveWalletId) {
      setBillError('Choose a wallet for this bill.');
      return;
    }

    const result = onAddBill({
      name: trimmedName,
      amount: parsedAmount,
      dueDay: parsedDueDay,
      frequency,
      category,
      walletId: effectiveWalletId,
    });

    if (!result.ok) {
      setBillError(result.error ?? 'Could not add recurring bill.');
      return;
    }

    setName('');
    setAmount('');
    setBillMessage(`Added ${trimmedName} (${formatMoney(parsedAmount, currency)}).`);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section aria-labelledby="bills-heading" className="border-b border-[var(--border-subtle)] pb-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1
              id="bills-heading"
              className="font-display text-2xl font-semibold text-[var(--text-primary)]"
            >
              Bills and Cashflow Runway
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Unpaid active bills are reserved automatically from Safe to Spend Today.
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="font-money text-2xl font-semibold text-[var(--text-primary)]">
              {formatMoney(totalMonthlyActiveBills, currency)}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Active recurring bills total
            </p>
          </div>
        </div>
      </section>

      {/* Recurring Bills List */}
      <section aria-labelledby="recurring-bills-heading" className="barya-card p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <CalendarClock
            className="h-4 w-4 text-[var(--accent-clay-text)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h2
            id="recurring-bills-heading"
            className="font-display text-lg font-semibold text-[var(--text-primary)]"
          >
            Recurring Bills
          </h2>
        </div>

        {state.bills.length === 0 ? (
          <p className="rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-4 text-sm text-[var(--text-secondary)]">
            No recurring bills added yet. Add rent, electricity, internet, or subscriptions to include them in your runway.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {state.bills.map((bill) => {
              const isPaidThisMonth = bill.lastPaidMonth === currentMonthKey;
              const walletName = walletMap.get(bill.walletId)?.name ?? 'Wallet';
              const categoryLabel = CATEGORY_META[bill.category]?.shortLabel ?? bill.category;

              return (
                <li
                  key={bill.id}
                  className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 md:flex-row md:items-center md:justify-between md:gap-4"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className={`text-base font-semibold ${
                          bill.active
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)] line-through'
                        }`}
                      >
                        {bill.name}
                      </p>
                      {!bill.active ? (
                        <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)] md:hidden">
                          Paused
                        </span>
                      ) : isPaidThisMonth ? (
                        <span className="rounded-full bg-[var(--accent-jade-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-jade-text)] md:hidden">
                          Paid this month
                        </span>
                      ) : (
                        <span className="rounded-full bg-[var(--accent-brass-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-brass-text)]">
                          Due day {bill.dueDay}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--text-muted)]">
                      <span>{FREQUENCY_LABELS[bill.frequency]}</span>
                      <span>{categoryLabel}</span>
                      <span>{walletName}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 md:flex-nowrap md:justify-end md:gap-3">
                    <span className="font-money text-base font-semibold text-[var(--text-primary)] md:w-28 md:shrink-0 md:text-right">
                      {formatMoney(bill.amount, currency)}
                    </span>

                    <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">
                      <div className="md:flex md:w-36 md:shrink-0 md:justify-end">
                        {bill.active && !isPaidThisMonth ? (
                          <button
                            type="button"
                            onClick={() => onMarkBillPaid(bill.id, bill.walletId)}
                            className="barya-btn-primary inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-3.5 text-xs md:w-full"
                          >
                            <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Mark bill paid</span>
                          </button>
                        ) : bill.active && isPaidThisMonth ? (
                          <span className="hidden min-h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] bg-[var(--accent-jade-soft)] px-3 text-xs font-semibold text-[var(--accent-jade-text)] md:inline-flex">
                            <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Paid this month</span>
                          </span>
                        ) : (
                          <span className="hidden min-h-11 w-full items-center justify-center whitespace-nowrap rounded-[var(--radius-md)] bg-[var(--bg-subtle)] px-3 text-xs font-medium text-[var(--text-muted)] md:inline-flex">
                            Paused
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleBillActive(bill.id)}
                        aria-label={bill.active ? `Pause ${bill.name}` : `Resume ${bill.name}`}
                        className="barya-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 text-xs md:w-24 md:shrink-0"
                      >
                        {bill.active ? (
                          <>
                            <Pause className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Resume</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteBill(bill.id)}
                        aria-label={`Delete ${bill.name}`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--accent-danger-soft)] hover:text-[var(--accent-danger-text)]"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Add Recurring Bill Form */}
      <section aria-labelledby="add-bill-heading" className="barya-card p-5 sm:p-6">
        <h2
          id="add-bill-heading"
          className="font-display mb-4 text-lg font-semibold text-[var(--text-primary)]"
        >
          Add Recurring Bill
        </h2>

        <form onSubmit={handleAddBillSubmit} className="space-y-4">
          {billError && (
            <p
              role="alert"
              className="rounded-[var(--radius-sm)] bg-[var(--accent-danger-soft)] px-3 py-2 text-sm text-[var(--accent-danger-text)]"
            >
              {billError}
            </p>
          )}
          {billMessage && (
            <p
              role="status"
              className="rounded-[var(--radius-sm)] bg-[var(--accent-jade-soft)] px-3 py-2 text-sm text-[var(--accent-jade-text)]"
            >
              {billMessage}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor={`${formId}-b-name`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Bill name
              </label>
              <input
                id={`${formId}-b-name`}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Meralco, PLDT Fiber, Rent"
                className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-b-amount`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Amount
              </label>
              <input
                id={`${formId}-b-amount`}
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1699"
                className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-b-due`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Due day of month (1 to 31)
              </label>
              <input
                id={`${formId}-b-due`}
                type="number"
                inputMode="numeric"
                min="1"
                max="31"
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-b-freq`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Frequency
              </label>
              <select
                id={`${formId}-b-freq`}
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as BillFrequency)}
                className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              >
                <option value="monthly">Monthly</option>
                <option value="biweekly">Every 2 weeks</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>

            <div>
              <label
                htmlFor={`${formId}-b-cat`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Category
              </label>
              <select
                id={`${formId}-b-cat`}
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryId)}
                className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={`${formId}-b-wallet`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Default wallet
              </label>
              <select
                id={`${formId}-b-wallet`}
                value={effectiveWalletId}
                onChange={(e) => setWalletId(e.target.value)}
                className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              >
                {activeWallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="barya-btn-primary inline-flex items-center gap-2 px-4 text-sm"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Add recurring bill</span>
          </button>
        </form>
      </section>

      {/* Chronological Cashflow Runway */}
      <section aria-labelledby="runway-heading" className="barya-card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="runway-heading"
              className="font-display text-lg font-semibold text-[var(--text-primary)]"
            >
              Cashflow Runway
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Projected liquid balance across upcoming paydays, recurring bills, and dated utang.
            </p>
          </div>
          <span className="rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)]">
            Next {isPro ? PRO_RUNWAY_DAYS : FREE_RUNWAY_DAYS} days
          </span>
        </div>

        {/* Flat summary band (no nested bordered cards) */}
        <dl className="mb-5 grid grid-cols-1 gap-4 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-[var(--text-muted)]">
              Starting liquid balance
            </dt>
            <dd className="font-money mt-1 text-lg font-semibold text-[var(--text-primary)]">
              {formatMoney(runway.startingLiquidBalance, currency)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--text-muted)]">
              Lowest projected ({windowStats.lowestDate})
            </dt>
            <dd
              className={`font-money mt-1 text-lg font-semibold ${
                windowStats.lowestBalance < 0
                  ? 'text-[var(--accent-danger-text)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {formatMoney(windowStats.lowestBalance, currency)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--text-muted)]">
              Projected ending balance
            </dt>
            <dd className="font-money mt-1 text-lg font-semibold text-[var(--text-primary)]">
              {formatMoney(windowStats.endingBalance, currency)}
            </dd>
          </div>
        </dl>

        {visibleEvents.length === 0 ? (
          <p className="rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-4 text-sm text-[var(--text-secondary)]">
            No scheduled paydays, bills, or utang due dates inside the next{' '}
            {isPro ? PRO_RUNWAY_DAYS : FREE_RUNWAY_DAYS} days.
          </p>
        ) : (
          <ol className="divide-y divide-[var(--border-subtle)]">
            {visibleEvents.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-money text-xs text-[var(--text-muted)]">
                      {ev.date}
                    </span>
                    <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
                      {getEventKindLabel(ev.kind)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm font-medium text-[var(--text-primary)]">
                    {ev.label}
                  </p>
                </div>

                <div className="text-right">
                  <p
                    className={`font-money text-sm font-semibold ${
                      ev.delta >= 0
                        ? 'text-[var(--accent-jade-text)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {formatMoney(ev.delta, currency, { signed: true })}
                  </p>
                  <p
                    className={`font-money text-xs ${
                      ev.projectedBalance < 0
                        ? 'font-semibold text-[var(--accent-danger-text)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    Balance {formatMoney(ev.projectedBalance, currency)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}

        {!isPro && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Lock className="h-4 w-4 text-[var(--accent-clay-text)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Days 31 to {PRO_RUNWAY_DAYS} runway forecast</span>
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                {proLockedEventsCount > 0
                  ? `${proLockedEventsCount} more scheduled cashflow events fall in days 31 to ${PRO_RUNWAY_DAYS}.`
                  : `See upcoming bills and paydays up to ${PRO_RUNWAY_DAYS} days ahead.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onRequestUpgrade('Unlock the 90-day cashflow runway forecast with Barya Pro.')
              }
              className="barya-btn-primary px-4 text-sm"
            >
              Unlock 90-Day Runway
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
