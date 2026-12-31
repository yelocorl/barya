import { useId, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet as WalletIcon,
} from 'lucide-react';
import {
  CATEGORY_META,
  FREE_WALLET_LIMIT,
  type ActionResult,
  type CategoryId,
  type LedgerState,
  type NewTransactionInput,
  type NewWalletInput,
  type Transaction,
  type Wallet,
  type WalletBalanceSummary,
  type WalletKind,
} from '@/types/ledger';
import { formatMoney, toLocalDateString } from '@/engine/money';

export interface WalletsViewProps {
  state: LedgerState;
  walletSummaries: WalletBalanceSummary[];
  onAddWallet: (input: NewWalletInput) => ActionResult<Wallet>;
  onArchiveWallet: (id: string) => ActionResult;
  onTransfer: (
    fromWalletId: string,
    toWalletId: string,
    amount: number,
    note?: string,
    date?: string,
  ) => ActionResult<Transaction>;
  onUpdateTransaction: (
    id: string,
    patch: Partial<NewTransactionInput>,
  ) => ActionResult<Transaction>;
  onDeleteTransaction: (id: string) => ActionResult;
  onRequestUpgrade: (reason?: string) => void;
}

const WALLET_KIND_OPTIONS: readonly { value: WalletKind; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'ewallet', label: 'E-Wallet' },
  { value: 'bank', label: 'Bank Account' },
  { value: 'credit', label: 'Credit Card' },
];

const CATEGORY_OPTIONS = Object.values(CATEGORY_META);

function getWalletKindLabel(kind: WalletKind): string {
  const found = WALLET_KIND_OPTIONS.find((item) => item.value === kind);
  return found ? found.label : kind;
}

function formatSignedTxAmount(tx: Transaction): {
  signedAmount: number;
  toneClass: string;
} {
  if (tx.kind === 'income' || tx.kind === 'utang_borrowed') {
    return { signedAmount: tx.amount, toneClass: 'text-[var(--accent-jade-text)]' };
  }
  if (tx.kind === 'utang_settlement') {
    if (tx.settlementDirection === 'i_owe') {
      return { signedAmount: -tx.amount, toneClass: 'text-[var(--text-primary)]' };
    }
    return { signedAmount: tx.amount, toneClass: 'text-[var(--accent-jade-text)]' };
  }
  if (tx.kind === 'transfer') {
    return { signedAmount: tx.amount, toneClass: 'text-[var(--text-secondary)]' };
  }
  return { signedAmount: -tx.amount, toneClass: 'text-[var(--text-primary)]' };
}

export function WalletsView({
  state,
  walletSummaries,
  onAddWallet,
  onArchiveWallet,
  onTransfer,
  onUpdateTransaction,
  onDeleteTransaction,
  onRequestUpgrade,
}: WalletsViewProps) {
  const formId = useId();
  const { currency, isPro } = state.settings;

  const activeSummaries = useMemo(
    () => walletSummaries.filter((item) => !item.wallet.archived),
    [walletSummaries],
  );

  const activeWallets = useMemo(
    () => activeSummaries.map((item) => item.wallet),
    [activeSummaries],
  );

  const walletMap = useMemo(
    () => new Map(state.wallets.map((w) => [w.id, w])),
    [state.wallets],
  );

  const liquidTotal = useMemo(
    () =>
      activeSummaries
        .filter((item) => item.wallet.kind !== 'credit')
        .reduce((sum, item) => sum + item.balance, 0),
    [activeSummaries],
  );

  // Add wallet form state
  const [walletName, setWalletName] = useState('');
  const [walletKind, setWalletKind] = useState<WalletKind>('ewallet');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [walletAliases, setWalletAliases] = useState('');
  const [walletMessage, setWalletMessage] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);

  // Transfer form state
  const [fromWalletId, setFromWalletId] = useState(activeWallets[0]?.id ?? '');
  const [toWalletId, setToWalletId] = useState(activeWallets[1]?.id ?? activeWallets[0]?.id ?? '');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [transferDate, setTransferDate] = useState(() => toLocalDateString(new Date()));
  const [transferMessage, setTransferMessage] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterWalletId, setFilterWalletId] = useState('all');
  const [filterCategory, setFilterCategory] = useState<'all' | CategoryId>('all');

  // Inline transaction edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState<CategoryId>('food');
  const [editWalletId, setEditWalletId] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const effectiveFromId = activeWallets.some((w) => w.id === fromWalletId)
    ? fromWalletId
    : (activeWallets[0]?.id ?? '');
  const effectiveToId = activeWallets.some((w) => w.id === toWalletId)
    ? toWalletId
    : (activeWallets.find((w) => w.id !== effectiveFromId)?.id ?? effectiveFromId);

  const filteredTransactions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...state.transactions]
      .filter((tx) => {
        if (filterWalletId !== 'all') {
          if (tx.walletId !== filterWalletId && tx.toWalletId !== filterWalletId) {
            return false;
          }
        }
        if (filterCategory !== 'all' && tx.category !== filterCategory) {
          return false;
        }
        if (query) {
          const haystack = [
            tx.description,
            tx.counterparty ?? '',
            tx.rawInput ?? '',
            CATEGORY_META[tx.category]?.label ?? '',
            walletMap.get(tx.walletId)?.name ?? '',
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(query)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) {
          return b.date.localeCompare(a.date);
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [state.transactions, filterWalletId, filterCategory, searchQuery, walletMap]);

  function handleAddWalletSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWalletMessage(null);
    setWalletError(null);

    const trimmedName = walletName.trim();
    if (!trimmedName) {
      setWalletError('Enter a wallet name.');
      return;
    }

    const parsedOpening = Number.parseFloat(openingBalance || '0');
    if (!Number.isFinite(parsedOpening)) {
      setWalletError('Enter a valid opening balance.');
      return;
    }

    const parsedAliases = walletAliases
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const result = onAddWallet({
      name: trimmedName,
      kind: walletKind,
      openingBalance: parsedOpening,
      aliases: parsedAliases,
    });

    if (result.requiresPro) {
      onRequestUpgrade('Track unlimited wallets beyond the 3 free wallets with Barya Pro.');
      return;
    }

    if (!result.ok) {
      setWalletError(result.error ?? 'Could not add wallet.');
      return;
    }

    setWalletName('');
    setOpeningBalance('0');
    setWalletAliases('');
    setWalletMessage(`Added ${trimmedName}.`);
  }

  function handleTransferSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTransferMessage(null);
    setTransferError(null);

    const parsedAmount = Number.parseFloat(transferAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setTransferError('Enter a transfer amount greater than 0.');
      return;
    }
    if (!effectiveFromId || !effectiveToId || effectiveFromId === effectiveToId) {
      setTransferError('Choose two different wallets for this transfer.');
      return;
    }

    const result = onTransfer(
      effectiveFromId,
      effectiveToId,
      parsedAmount,
      transferNote.trim() || undefined,
      transferDate,
    );

    if (!result.ok) {
      setTransferError(result.error ?? 'Could not record transfer.');
      return;
    }

    setTransferAmount('');
    setTransferNote('');
    setTransferMessage(`Recorded transfer of ${formatMoney(parsedAmount, currency)}.`);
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

  const hasActiveFilters =
    searchQuery.trim().length > 0 || filterWalletId !== 'all' || filterCategory !== 'all';

  return (
    <div className="space-y-6">
      {/* Liquid Summary Header */}
      <section aria-labelledby="wallets-heading" className="border-b border-[var(--border-subtle)] pb-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1
              id="wallets-heading"
              className="font-display text-2xl font-semibold text-[var(--text-primary)]"
            >
              Wallets and Ledger
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Liquid total across cash, e-wallets, and bank accounts.
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="font-money text-3xl font-semibold text-[var(--text-primary)]">
              {formatMoney(liquidTotal, currency)}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {isPro
                ? `${activeSummaries.length} active wallets`
                : `${activeSummaries.length} of ${FREE_WALLET_LIMIT} free wallets used`}
            </p>
          </div>
        </div>
      </section>

      {/* Active Wallet Cards */}
      <section aria-label="Active wallets" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {activeSummaries.map((item) => (
          <article key={item.wallet.id} className="barya-card flex flex-col justify-between p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <WalletIcon
                      className="h-4 w-4 text-[var(--accent-clay-text)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <h2 className="text-base font-semibold text-[var(--text-primary)]">
                      {item.wallet.name}
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {getWalletKindLabel(item.wallet.kind)}
                  </p>
                </div>

                {activeSummaries.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onArchiveWallet(item.wallet.id)}
                    className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] px-2.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    Archive
                  </button>
                )}
              </div>

              <p className="font-money mt-4 text-2xl font-semibold text-[var(--text-primary)]">
                {formatMoney(item.balance, currency)}
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
              <span>
                In:{' '}
                <strong className="font-money font-medium text-[var(--accent-jade-text)]">
                  {formatMoney(item.monthlyInflow, currency)}
                </strong>
              </span>
              <span>
                Out:{' '}
                <strong className="font-money font-medium text-[var(--text-primary)]">
                  {formatMoney(item.monthlyOutflow, currency)}
                </strong>
              </span>
            </div>
          </article>
        ))}
      </section>

      {/* Add Wallet & Quick Transfer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section aria-labelledby="add-wallet-heading" className="barya-card p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2
              id="add-wallet-heading"
              className="font-display text-lg font-semibold text-[var(--text-primary)]"
            >
              Add Wallet
            </h2>
            {!isPro && (
              <span className="text-xs text-[var(--text-muted)]">
                {activeSummaries.length} of {FREE_WALLET_LIMIT} free
              </span>
            )}
          </div>

          <form onSubmit={handleAddWalletSubmit} className="space-y-3">
            {walletError && (
              <p
                role="alert"
                className="rounded-[var(--radius-sm)] bg-[var(--accent-danger-soft)] px-3 py-2 text-sm text-[var(--accent-danger-text)]"
              >
                {walletError}
              </p>
            )}
            {walletMessage && (
              <p
                role="status"
                className="rounded-[var(--radius-sm)] bg-[var(--accent-jade-soft)] px-3 py-2 text-sm text-[var(--accent-jade-text)]"
              >
                {walletMessage}
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${formId}-w-name`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Wallet name
                </label>
                <input
                  id={`${formId}-w-name`}
                  type="text"
                  value={walletName}
                  onChange={(e) => setWalletName(e.target.value)}
                  placeholder="Maya, SeaBank, BDO"
                  className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor={`${formId}-w-kind`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Account type
                </label>
                <select
                  id={`${formId}-w-kind`}
                  value={walletKind}
                  onChange={(e) => setWalletKind(e.target.value as WalletKind)}
                  className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
                >
                  {WALLET_KIND_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`${formId}-w-opening`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Opening balance
                </label>
                <input
                  id={`${formId}-w-opening`}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor={`${formId}-w-aliases`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Quick-log nicknames (optional)
                </label>
                <input
                  id={`${formId}-w-aliases`}
                  type="text"
                  value={walletAliases}
                  onChange={(e) => setWalletAliases(e.target.value)}
                  placeholder="maya, paymaya"
                  className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="barya-btn-primary inline-flex items-center gap-2 px-4 text-sm"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Add wallet</span>
            </button>
          </form>
        </section>

        <section aria-labelledby="transfer-heading" className="barya-card p-5">
          <div className="mb-4 flex items-center gap-2">
            <ArrowLeftRight
              className="h-4 w-4 text-[var(--accent-clay-text)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h2
              id="transfer-heading"
              className="font-display text-lg font-semibold text-[var(--text-primary)]"
            >
              Transfer Between Wallets
            </h2>
          </div>

          <form onSubmit={handleTransferSubmit} className="space-y-3">
            {transferError && (
              <p
                role="alert"
                className="rounded-[var(--radius-sm)] bg-[var(--accent-danger-soft)] px-3 py-2 text-sm text-[var(--accent-danger-text)]"
              >
                {transferError}
              </p>
            )}
            {transferMessage && (
              <p
                role="status"
                className="rounded-[var(--radius-sm)] bg-[var(--accent-jade-soft)] px-3 py-2 text-sm text-[var(--accent-jade-text)]"
              >
                {transferMessage}
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${formId}-t-from`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  From wallet
                </label>
                <select
                  id={`${formId}-t-from`}
                  value={effectiveFromId}
                  onChange={(e) => setFromWalletId(e.target.value)}
                  className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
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
                  htmlFor={`${formId}-t-to`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  To wallet
                </label>
                <select
                  id={`${formId}-t-to`}
                  value={effectiveToId}
                  onChange={(e) => setToWalletId(e.target.value)}
                  className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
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
                  htmlFor={`${formId}-t-amount`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Amount
                </label>
                <input
                  id={`${formId}-t-amount`}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  placeholder="1000"
                  className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor={`${formId}-t-date`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Date
                </label>
                <input
                  id={`${formId}-t-date`}
                  type="date"
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor={`${formId}-t-note`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Note (optional)
                </label>
                <input
                  id={`${formId}-t-note`}
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Cash in for bills"
                  className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={activeWallets.length < 2}
              className="barya-btn-secondary inline-flex items-center gap-2 px-4 text-sm"
            >
              <ArrowLeftRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Record transfer</span>
            </button>
          </form>
        </section>
      </div>

      {/* Full Searchable & Filterable Ledger */}
      <section aria-labelledby="ledger-history-heading" className="barya-card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="ledger-history-heading"
            className="font-display text-lg font-semibold text-[var(--text-primary)]"
          >
            Transaction History
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            Showing {filteredTransactions.length} of {state.transactions.length} entries
          </span>
        </div>

        <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <label htmlFor={`${formId}-search`} className="sr-only">
              Search transactions
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              id={`${formId}-search`}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search description, merchant, or person"
              className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] pl-9 pr-3 text-base text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label htmlFor={`${formId}-f-wallet`} className="sr-only">
              Filter by wallet
            </label>
            <select
              id={`${formId}-f-wallet`}
              value={filterWalletId}
              onChange={(e) => setFilterWalletId(e.target.value)}
              className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
            >
              <option value="all">All wallets</option>
              {state.wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                  {w.archived ? ' (Archived)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${formId}-f-cat`} className="sr-only">
              Filter by category
            </label>
            <select
              id={`${formId}-f-cat`}
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as 'all' | CategoryId)}
              className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
            >
              <option value="all">All categories</option>
              {CATEGORY_OPTIONS.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mb-4">
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setFilterWalletId('all');
                setFilterCategory('all');
              }}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] px-3 text-sm font-medium text-[var(--accent-clay-text)] transition-colors hover:bg-[var(--bg-subtle)]"
            >
              Clear filters
            </button>
          </div>
        )}

        {filteredTransactions.length === 0 ? (
          <p className="rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-4 text-sm text-[var(--text-secondary)]">
            {hasActiveFilters
              ? 'No transactions match your current search or filter.'
              : 'No transactions recorded yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filteredTransactions.map((tx) => {
              const wallet = walletMap.get(tx.walletId);
              const toWallet = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
              const categoryLabel = CATEGORY_META[tx.category]?.shortLabel ?? tx.category;
              const { signedAmount, toneClass } = formatSignedTxAmount(tx);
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
                            htmlFor={`w-edit-desc-${tx.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Description
                          </label>
                          <input
                            id={`w-edit-desc-${tx.id}`}
                            type="text"
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`w-edit-amt-${tx.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Amount
                          </label>
                          <input
                            id={`w-edit-amt-${tx.id}`}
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
                            htmlFor={`w-edit-cat-${tx.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Category
                          </label>
                          <select
                            id={`w-edit-cat-${tx.id}`}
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
                            htmlFor={`w-edit-wallet-${tx.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Wallet
                          </label>
                          <select
                            id={`w-edit-wallet-${tx.id}`}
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
                            htmlFor={`w-edit-date-${tx.id}`}
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Date
                          </label>
                          <input
                            id={`w-edit-date-${tx.id}`}
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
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
