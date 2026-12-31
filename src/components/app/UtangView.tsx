import { useId, useMemo, useState } from 'react';
import { Check, Copy, HandCoins, Plus, Trash2 } from 'lucide-react';
import {
  type ActionResult,
  type LedgerState,
  type NewUtangInput,
  type ReminderLanguage,
  type Transaction,
  type UtangDirection,
  type UtangRecord,
} from '@/types/ledger';
import { buildUtangReminderText } from '@/engine/calculations';
import { formatMoney, toLocalDateString } from '@/engine/money';

export interface UtangViewProps {
  state: LedgerState;
  onAddUtang: (input: NewUtangInput) => ActionResult<UtangRecord>;
  onSettleUtang: (
    utangId: string,
    walletId: string,
    date?: string,
  ) => ActionResult<Transaction>;
  onDeleteUtang: (utangId: string) => ActionResult;
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy selection copy
    }
  }

  if (typeof document === 'undefined') {
    return false;
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function UtangView({
  state,
  onAddUtang,
  onSettleUtang,
  onDeleteUtang,
}: UtangViewProps) {
  const formId = useId();
  const { currency } = state.settings;

  const activeWallets = useMemo(
    () => state.wallets.filter((w) => !w.archived),
    [state.wallets],
  );

  const walletMap = useMemo(
    () => new Map(state.wallets.map((w) => [w.id, w])),
    [state.wallets],
  );

  const [activeDirection, setActiveDirection] = useState<UtangDirection>('owed_to_me');
  const [showSettled, setShowSettled] = useState(false);
  const [reminderLanguage, setReminderLanguage] = useState<ReminderLanguage>('taglish');

  // Add Utang form state
  const [person, setPerson] = useState('');
  const [direction, setDirection] = useState<UtangDirection>('owed_to_me');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(() => toLocalDateString(new Date()));
  const [dueDate, setDueDate] = useState('');
  const [recordWalletMovement, setRecordWalletMovement] = useState(true);
  const [originWalletId, setOriginWalletId] = useState(activeWallets[0]?.id ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [formMessage, setFormMessage] = useState<string | null>(null);

  // Settle inline flow state
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [settleWalletId, setSettleWalletId] = useState(activeWallets[0]?.id ?? '');
  const [settleDate, setSettleDate] = useState(() => toLocalDateString(new Date()));
  const [settleError, setSettleError] = useState<string | null>(null);

  // Copy reminder feedback state
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [manualCopyRecord, setManualCopyRecord] = useState<{
    id: string;
    text: string;
  } | null>(null);

  const effectiveOriginWalletId = activeWallets.some((w) => w.id === originWalletId)
    ? originWalletId
    : (activeWallets[0]?.id ?? '');

  const owedToMeOpen = useMemo(
    () => state.utangs.filter((u) => u.direction === 'owed_to_me' && u.status === 'open'),
    [state.utangs],
  );
  const iOweOpen = useMemo(
    () => state.utangs.filter((u) => u.direction === 'i_owe' && u.status === 'open'),
    [state.utangs],
  );

  const owedToMeTotal = useMemo(
    () => owedToMeOpen.reduce((sum, u) => sum + u.amount, 0),
    [owedToMeOpen],
  );
  const iOweTotal = useMemo(
    () => iOweOpen.reduce((sum, u) => sum + u.amount, 0),
    [iOweOpen],
  );

  const visibleOpen = useMemo(
    () =>
      state.utangs
        .filter((u) => u.direction === activeDirection && u.status === 'open')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.utangs, activeDirection],
  );

  const visibleSettled = useMemo(
    () =>
      state.utangs
        .filter((u) => u.direction === activeDirection && u.status === 'settled')
        .sort((a, b) => (b.settledAt ?? b.date).localeCompare(a.settledAt ?? a.date)),
    [state.utangs, activeDirection],
  );

  function handleAddUtangSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFormMessage(null);

    const trimmedPerson = person.trim();
    if (!trimmedPerson) {
      setFormError('Enter the name of the person.');
      return;
    }

    const parsedAmount = Number.parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Enter an amount greater than 0.');
      return;
    }

    const result = onAddUtang({
      person: trimmedPerson,
      direction,
      amount: parsedAmount,
      reason: reason.trim() || 'Shared expense',
      date,
      dueDate: dueDate || undefined,
      originWalletId: recordWalletMovement ? effectiveOriginWalletId : undefined,
      recordWalletMovement,
    });

    if (!result.ok) {
      setFormError(result.error ?? 'Could not save this utang record.');
      return;
    }

    setPerson('');
    setAmount('');
    setReason('');
    setDueDate('');
    setActiveDirection(direction);
    setFormMessage(
      `Saved ${formatMoney(parsedAmount, currency)} ${
        direction === 'owed_to_me' ? `owed by ${trimmedPerson}` : `owed to ${trimmedPerson}`
      }.`,
    );
  }

  function openSettlePanel(utang: UtangRecord) {
    setSettlingId(utang.id);
    const defaultWallet =
      utang.originWalletId && activeWallets.some((w) => w.id === utang.originWalletId)
        ? utang.originWalletId
        : (activeWallets[0]?.id ?? '');
    setSettleWalletId(defaultWallet);
    setSettleDate(toLocalDateString(new Date()));
    setSettleError(null);
  }

  function handleConfirmSettle(event: React.FormEvent<HTMLFormElement>, utangId: string) {
    event.preventDefault();
    setSettleError(null);
    if (!settleWalletId) {
      setSettleError('Choose the wallet used for settlement.');
      return;
    }
    const result = onSettleUtang(utangId, settleWalletId, settleDate);
    if (!result.ok) {
      setSettleError(result.error ?? 'Could not settle this utang record.');
      return;
    }
    setSettlingId(null);
    setSettleError(null);
  }

  async function handleCopyReminder(utang: UtangRecord) {
    const text = buildUtangReminderText(utang, currency, reminderLanguage);
    const copied = await copyTextWithFallback(text);
    if (copied) {
      setCopiedId(utang.id);
      setManualCopyRecord(null);
      window.setTimeout(() => {
        setCopiedId((current) => (current === utang.id ? null : current));
      }, 3000);
    } else {
      setManualCopyRecord({ id: utang.id, text });
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Summary Tabs */}
      <section aria-labelledby="utang-heading" className="space-y-5 border-b border-[var(--border-subtle)] pb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1
              id="utang-heading"
              className="font-display text-2xl font-semibold text-[var(--text-primary)]"
            >
              Utang and Splits
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Track shared meals and IOUs, settle straight into a wallet, and copy polite reminders.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-1">
            <span className="px-2 text-xs font-medium text-[var(--text-muted)]">
              Reminder tone
            </span>
            <button
              type="button"
              onClick={() => setReminderLanguage('taglish')}
              aria-pressed={reminderLanguage === 'taglish'}
              className={`min-h-11 rounded-[var(--radius-sm)] px-3 text-xs font-semibold transition-colors ${
                reminderLanguage === 'taglish'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Taglish
            </button>
            <button
              type="button"
              onClick={() => setReminderLanguage('english')}
              aria-pressed={reminderLanguage === 'english'}
              className={`min-h-11 rounded-[var(--radius-sm)] px-3 text-xs font-semibold transition-colors ${
                reminderLanguage === 'english'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              English
            </button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Utang direction"
          className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeDirection === 'owed_to_me'}
            onClick={() => setActiveDirection('owed_to_me')}
            className={`flex min-h-11 flex-col items-start rounded-[var(--radius-md)] border p-4 text-left transition-colors ${
              activeDirection === 'owed_to_me'
                ? 'border-[var(--accent-clay)] bg-[var(--accent-clay-soft)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
            }`}
          >
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              Owed to Me ({owedToMeOpen.length} open)
            </span>
            <span className="font-money mt-1 text-2xl font-semibold text-[var(--text-primary)]">
              {formatMoney(owedToMeTotal, currency)}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeDirection === 'i_owe'}
            onClick={() => setActiveDirection('i_owe')}
            className={`flex min-h-11 flex-col items-start rounded-[var(--radius-md)] border p-4 text-left transition-colors ${
              activeDirection === 'i_owe'
                ? 'border-[var(--accent-clay)] bg-[var(--accent-clay-soft)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
            }`}
          >
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              I Owe ({iOweOpen.length} open)
            </span>
            <span className="font-money mt-1 text-2xl font-semibold text-[var(--text-primary)]">
              {formatMoney(iOweTotal, currency)}
            </span>
          </button>
        </div>
      </section>

      {/* Open Utang List */}
      <section aria-labelledby="open-utang-heading" className="barya-card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HandCoins
              className="h-4 w-4 text-[var(--accent-clay-text)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h2
              id="open-utang-heading"
              className="font-display text-lg font-semibold text-[var(--text-primary)]"
            >
              {activeDirection === 'owed_to_me' ? 'People Who Owe You' : 'Balances You Owe'}
            </h2>
          </div>

          {visibleSettled.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSettled((prev) => !prev)}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] px-3 text-sm font-medium text-[var(--accent-clay-text)] transition-colors hover:bg-[var(--bg-subtle)]"
            >
              {showSettled
                ? 'Hide settled'
                : `Show settled (${visibleSettled.length})`}
            </button>
          )}
        </div>

        {visibleOpen.length === 0 ? (
          <p className="rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-4 text-sm text-[var(--text-secondary)]">
            {activeDirection === 'owed_to_me'
              ? 'No open balances owed to you right now.'
              : 'No open balances that you owe right now.'}
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {visibleOpen.map((utang) => {
              const isSettling = settlingId === utang.id;
              const isCopied = copiedId === utang.id;
              const showManualCopy = manualCopyRecord?.id === utang.id;

              return (
                <li key={utang.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-semibold text-[var(--text-primary)]">
                          {utang.person}
                        </p>
                        {utang.dueDate && (
                          <span className="rounded-full bg-[var(--accent-brass-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-brass-text)]">
                            Due <span className="font-money">{utang.dueDate}</span>
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[var(--text-secondary)]">{utang.reason}</p>
                      <p className="font-money text-xs text-[var(--text-muted)]">
                        Logged {utang.date}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <p className="font-money text-lg font-semibold text-[var(--text-primary)]">
                        {formatMoney(utang.amount, currency)}
                      </p>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyReminder(utang)}
                          className="barya-btn-secondary inline-flex items-center gap-1.5 px-3 text-xs"
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[var(--accent-jade-text)]" strokeWidth={1.75} aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              <span>Copy reminder</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => openSettlePanel(utang)}
                          className="barya-btn-primary inline-flex items-center gap-1.5 px-3.5 text-xs"
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>Mark paid</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteUtang(utang.id)}
                          aria-label={`Delete utang for ${utang.person}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--accent-danger-soft)] hover:text-[var(--accent-danger-text)]"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {isCopied && (
                    <p
                      role="status"
                      aria-live="polite"
                      className="mt-2 text-xs text-[var(--accent-jade-text)]"
                    >
                      Polite {reminderLanguage === 'taglish' ? 'Taglish' : 'English'} reminder copied to clipboard.
                    </p>
                  )}

                  {showManualCopy && manualCopyRecord && (
                    <div className="mt-3 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-3">
                      <label
                        htmlFor={`manual-copy-${utang.id}`}
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Clipboard access is blocked here. Copy this message directly:
                      </label>
                      <textarea
                        id={`manual-copy-${utang.id}`}
                        readOnly
                        rows={3}
                        value={manualCopyRecord.text}
                        onFocus={(e) => e.currentTarget.select()}
                        className="w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 text-base text-[var(--text-primary)]"
                      />
                    </div>
                  )}

                  {isSettling && (
                    <form
                      onSubmit={(e) => handleConfirmSettle(e, utang.id)}
                      className="mt-3 space-y-3 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-3.5"
                    >
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {utang.direction === 'owed_to_me'
                          ? `Record payment received from ${utang.person}`
                          : `Record payment sent to ${utang.person}`}
                      </p>

                      {settleError && (
                        <p role="alert" className="text-sm text-[var(--accent-danger-text)]">
                          {settleError}
                        </p>
                      )}

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`settle-wallet-${utang.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            {utang.direction === 'owed_to_me'
                              ? 'Receive into wallet'
                              : 'Pay from wallet'}
                          </label>
                          <select
                            id={`settle-wallet-${utang.id}`}
                            value={settleWalletId}
                            onChange={(e) => setSettleWalletId(e.target.value)}
                            className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                          >
                            {activeWallets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor={`settle-date-${utang.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Settlement date
                          </label>
                          <input
                            id={`settle-date-${utang.id}`}
                            type="date"
                            value={settleDate}
                            onChange={(e) => setSettleDate(e.target.value)}
                            className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSettlingId(null)}
                          className="barya-btn-secondary px-3.5 text-sm"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="barya-btn-primary inline-flex items-center gap-1.5 px-4 text-sm"
                        >
                          <Check className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          <span>Confirm settlement</span>
                        </button>
                      </div>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {showSettled && visibleSettled.length > 0 && (
          <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
            <h3 className="mb-3 text-sm font-semibold text-[var(--text-secondary)]">
              Settled History
            </h3>
            <ul className="divide-y divide-[var(--border-subtle)]">
              {visibleSettled.map((utang) => {
                const settledWallet = utang.settledWalletId
                  ? walletMap.get(utang.settledWalletId)?.name
                  : undefined;

                return (
                  <li
                    key={utang.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {utang.person}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {utang.reason}
                        {settledWallet ? `, settled via ${settledWallet}` : ''}
                        {utang.settledAt ? `, ${utang.settledAt}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[var(--accent-jade-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-jade-text)]">
                        Settled
                      </span>
                      <span className="font-money text-sm font-semibold text-[var(--text-secondary)]">
                        {formatMoney(utang.amount, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteUtang(utang.id)}
                        aria-label={`Delete settled utang for ${utang.person}`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--accent-danger-soft)] hover:text-[var(--accent-danger-text)]"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* Add Utang Form */}
      <section aria-labelledby="add-utang-heading" className="barya-card p-5 sm:p-6">
        <h2
          id="add-utang-heading"
          className="font-display mb-4 text-lg font-semibold text-[var(--text-primary)]"
        >
          Add Utang Record
        </h2>

        <form onSubmit={handleAddUtangSubmit} className="space-y-4">
          {formError && (
            <p
              role="alert"
              className="rounded-[var(--radius-sm)] bg-[var(--accent-danger-soft)] px-3 py-2 text-sm text-[var(--accent-danger-text)]"
            >
              {formError}
            </p>
          )}
          {formMessage && (
            <p
              role="status"
              className="rounded-[var(--radius-sm)] bg-[var(--accent-jade-soft)] px-3 py-2 text-sm text-[var(--accent-jade-text)]"
            >
              {formMessage}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor={`${formId}-person`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Person
              </label>
              <input
                id={`${formId}-person`}
                type="text"
                value={person}
                onChange={(e) => setPerson(e.target.value)}
                placeholder="Mark, Ana, Carlo"
                className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-dir`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Direction
              </label>
              <select
                id={`${formId}-dir`}
                value={direction}
                onChange={(e) => setDirection(e.target.value as UtangDirection)}
                className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              >
                <option value="owed_to_me">Owed to me (I lent or fronted)</option>
                <option value="i_owe">I owe (I borrowed)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor={`${formId}-amount`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Amount
              </label>
              <input
                id={`${formId}-amount`}
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="500"
                className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-reason`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Reason
              </label>
              <input
                id={`${formId}-reason`}
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Samgyupsal split, Grab ride"
                className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-date`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Date
              </label>
              <input
                id={`${formId}-date`}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-due`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Due date (optional)
              </label>
              <input
                id={`${formId}-due`}
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-3.5">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={recordWalletMovement}
                onChange={(e) => setRecordWalletMovement(e.target.checked)}
                className="h-4 w-4"
              />
              <span>Update wallet balance immediately</span>
            </label>

            {recordWalletMovement && (
              <div className="min-w-44 flex-1 sm:flex-none">
                <label htmlFor={`${formId}-wallet`} className="sr-only">
                  Wallet for immediate movement
                </label>
                <select
                  id={`${formId}-wallet`}
                  value={effectiveOriginWalletId}
                  onChange={(e) => setOriginWalletId(e.target.value)}
                  className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-base text-[var(--text-primary)]"
                >
                  {activeWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <button
            type="submit"
            className="barya-btn-primary inline-flex items-center gap-2 px-4 text-sm"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Save utang</span>
          </button>
        </form>
      </section>
    </div>
  );
}
