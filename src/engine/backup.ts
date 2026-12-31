import {
  CATEGORY_META,
  LEDGER_SCHEMA_VERSION,
  type AppSettings,
  type BillFrequency,
  type CategoryId,
  type CurrencyCode,
  type ImportResult,
  type LedgerState,
  type RecurringBill,
  type ThemeMode,
  type Transaction,
  type TransactionKind,
  type UtangDirection,
  type UtangRecord,
  type UtangStatus,
  type Wallet,
  type WalletKind,
} from '@/types/ledger';
import { roundMoney } from '@/engine/money';

const VALID_WALLET_KINDS = new Set<WalletKind>(['cash', 'ewallet', 'bank', 'credit']);
const VALID_TX_KINDS = new Set<TransactionKind>([
  'expense',
  'income',
  'transfer',
  'utang_lent',
  'utang_borrowed',
  'utang_settlement',
]);
const VALID_CATEGORIES = new Set<CategoryId>(Object.keys(CATEGORY_META) as CategoryId[]);
const VALID_UTANG_DIRECTIONS = new Set<UtangDirection>(['owed_to_me', 'i_owe']);
const VALID_UTANG_STATUSES = new Set<UtangStatus>(['open', 'settled']);
const VALID_BILL_FREQUENCIES = new Set<BillFrequency>(['monthly', 'biweekly', 'weekly']);
const VALID_CURRENCIES = new Set<CurrencyCode>(['PHP', 'USD']);
const VALID_THEMES = new Set<ThemeMode>(['light', 'dark', 'system']);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_KEY_RE = /^\d{4}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsToCsv(state: LedgerState): string {
  const walletNames = new Map(state.wallets.map((w) => [w.id, w.name]));
  const currency = state.settings.currency;

  const header = [
    'Date',
    'Kind',
    'Description',
    'Category',
    'Amount',
    'Currency',
    'Wallet',
    'ToWallet',
    'Counterparty',
    'RawInput',
  ].join(',');

  const sorted = [...state.transactions].sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return b.createdAt.localeCompare(a.createdAt);
  });

  const rows = sorted.map((tx) =>
    [
      escapeCsvCell(tx.date),
      escapeCsvCell(tx.kind),
      escapeCsvCell(tx.description),
      escapeCsvCell(CATEGORY_META[tx.category]?.label ?? tx.category),
      escapeCsvCell(roundMoney(tx.amount)),
      escapeCsvCell(currency),
      escapeCsvCell(walletNames.get(tx.walletId) ?? tx.walletId),
      escapeCsvCell(tx.toWalletId ? (walletNames.get(tx.toWalletId) ?? tx.toWalletId) : ''),
      escapeCsvCell(tx.counterparty ?? ''),
      escapeCsvCell(tx.rawInput ?? ''),
    ].join(','),
  );

  return [header, ...rows].join('\n');
}

export function exportLedgerToJson(state: LedgerState): string {
  return JSON.stringify(state, null, 2);
}

function validateWallet(raw: unknown): Wallet | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;
  if (typeof raw.kind !== 'string' || !VALID_WALLET_KINDS.has(raw.kind as WalletKind)) {
    return null;
  }
  if (typeof raw.openingBalance !== 'number' || !Number.isFinite(raw.openingBalance)) {
    return null;
  }
  if (!Array.isArray(raw.aliases) || !raw.aliases.every((a) => typeof a === 'string')) {
    return null;
  }
  if (raw.archived !== undefined && typeof raw.archived !== 'boolean') return null;
  if (typeof raw.createdAt !== 'string' || !raw.createdAt.trim()) return null;

  return {
    id: raw.id,
    name: raw.name.trim(),
    kind: raw.kind as WalletKind,
    openingBalance: roundMoney(raw.openingBalance),
    aliases: raw.aliases.map((a) => a.trim().toLowerCase()).filter(Boolean),
    archived: raw.archived,
    createdAt: raw.createdAt,
  };
}

function validateTransaction(raw: unknown): Transaction | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.kind !== 'string' || !VALID_TX_KINDS.has(raw.kind as TransactionKind)) {
    return null;
  }
  if (
    typeof raw.amount !== 'number' ||
    !Number.isFinite(raw.amount) ||
    roundMoney(raw.amount) <= 0
  ) {
    return null;
  }
  if (typeof raw.description !== 'string') return null;
  if (
    typeof raw.category !== 'string' ||
    !VALID_CATEGORIES.has(raw.category as CategoryId)
  ) {
    return null;
  }
  if (typeof raw.walletId !== 'string' || !raw.walletId.trim()) return null;
  if (typeof raw.date !== 'string' || !ISO_DATE_RE.test(raw.date)) return null;
  if (typeof raw.createdAt !== 'string' || !raw.createdAt.trim()) return null;

  if (
    raw.settlementDirection !== undefined &&
    (typeof raw.settlementDirection !== 'string' ||
      !VALID_UTANG_DIRECTIONS.has(raw.settlementDirection as UtangDirection))
  ) {
    return null;
  }

  return {
    id: raw.id,
    kind: raw.kind as TransactionKind,
    amount: roundMoney(raw.amount),
    description: raw.description,
    category: raw.category as CategoryId,
    walletId: raw.walletId,
    toWalletId: typeof raw.toWalletId === 'string' ? raw.toWalletId : undefined,
    counterparty: typeof raw.counterparty === 'string' ? raw.counterparty : undefined,
    utangId: typeof raw.utangId === 'string' ? raw.utangId : undefined,
    settlementDirection: raw.settlementDirection as UtangDirection | undefined,
    billId: typeof raw.billId === 'string' ? raw.billId : undefined,
    date: raw.date,
    createdAt: raw.createdAt,
    rawInput: typeof raw.rawInput === 'string' ? raw.rawInput : undefined,
  };
}

function validateUtang(raw: unknown): UtangRecord | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.person !== 'string' || !raw.person.trim()) return null;
  if (
    typeof raw.direction !== 'string' ||
    !VALID_UTANG_DIRECTIONS.has(raw.direction as UtangDirection)
  ) {
    return null;
  }
  if (
    typeof raw.amount !== 'number' ||
    !Number.isFinite(raw.amount) ||
    roundMoney(raw.amount) <= 0
  ) {
    return null;
  }
  if (typeof raw.reason !== 'string') return null;
  if (typeof raw.date !== 'string' || !ISO_DATE_RE.test(raw.date)) return null;
  if (
    raw.dueDate !== undefined &&
    (typeof raw.dueDate !== 'string' || !ISO_DATE_RE.test(raw.dueDate))
  ) {
    return null;
  }
  if (
    typeof raw.status !== 'string' ||
    !VALID_UTANG_STATUSES.has(raw.status as UtangStatus)
  ) {
    return null;
  }
  if (typeof raw.createdAt !== 'string' || !raw.createdAt.trim()) return null;

  return {
    id: raw.id,
    person: raw.person.trim(),
    direction: raw.direction as UtangDirection,
    amount: roundMoney(raw.amount),
    reason: raw.reason,
    date: raw.date,
    dueDate: typeof raw.dueDate === 'string' ? raw.dueDate : undefined,
    status: raw.status as UtangStatus,
    originWalletId:
      typeof raw.originWalletId === 'string' ? raw.originWalletId : undefined,
    settledAt: typeof raw.settledAt === 'string' ? raw.settledAt : undefined,
    settledWalletId:
      typeof raw.settledWalletId === 'string' ? raw.settledWalletId : undefined,
    settlementTransactionId:
      typeof raw.settlementTransactionId === 'string'
        ? raw.settlementTransactionId
        : undefined,
    createdAt: raw.createdAt,
  };
}

function validateBill(raw: unknown): RecurringBill | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;
  if (
    typeof raw.amount !== 'number' ||
    !Number.isFinite(raw.amount) ||
    roundMoney(raw.amount) <= 0
  ) {
    return null;
  }
  if (
    typeof raw.category !== 'string' ||
    !VALID_CATEGORIES.has(raw.category as CategoryId)
  ) {
    return null;
  }
  if (typeof raw.walletId !== 'string' || !raw.walletId.trim()) return null;
  if (
    typeof raw.dueDay !== 'number' ||
    !Number.isInteger(raw.dueDay) ||
    raw.dueDay < 1 ||
    raw.dueDay > 31
  ) {
    return null;
  }
  if (
    typeof raw.frequency !== 'string' ||
    !VALID_BILL_FREQUENCIES.has(raw.frequency as BillFrequency)
  ) {
    return null;
  }
  if (
    raw.lastPaidMonth !== undefined &&
    (typeof raw.lastPaidMonth !== 'string' || !MONTH_KEY_RE.test(raw.lastPaidMonth))
  ) {
    return null;
  }
  if (
    raw.lastPaidDate !== undefined &&
    (typeof raw.lastPaidDate !== 'string' || !ISO_DATE_RE.test(raw.lastPaidDate))
  ) {
    return null;
  }
  if (typeof raw.active !== 'boolean') return null;

  return {
    id: raw.id,
    name: raw.name.trim(),
    amount: roundMoney(raw.amount),
    category: raw.category as CategoryId,
    walletId: raw.walletId,
    dueDay: raw.dueDay,
    frequency: raw.frequency as BillFrequency,
    lastPaidMonth: typeof raw.lastPaidMonth === 'string' ? raw.lastPaidMonth : undefined,
    lastPaidDate: typeof raw.lastPaidDate === 'string' ? raw.lastPaidDate : undefined,
    active: raw.active,
  };
}

function validateSettings(raw: unknown): AppSettings | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.currency !== 'string' ||
    !VALID_CURRENCIES.has(raw.currency as CurrencyCode)
  ) {
    return null;
  }
  if (
    typeof raw.monthlyBudget !== 'number' ||
    !Number.isFinite(raw.monthlyBudget) ||
    raw.monthlyBudget < 0
  ) {
    return null;
  }
  if (
    !Array.isArray(raw.paydayDays) ||
    !raw.paydayDays.every(
      (d) => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 31,
    )
  ) {
    return null;
  }
  if (
    typeof raw.expectedPaydayIncome !== 'number' ||
    !Number.isFinite(raw.expectedPaydayIncome) ||
    raw.expectedPaydayIncome < 0
  ) {
    return null;
  }
  if (typeof raw.theme !== 'string' || !VALID_THEMES.has(raw.theme as ThemeMode)) {
    return null;
  }
  if (typeof raw.isPro !== 'boolean') return null;
  if (typeof raw.privacyShieldDefault !== 'boolean') return null;
  if (raw.proUnlockedAt !== undefined && typeof raw.proUnlockedAt !== 'string') {
    return null;
  }
  if (raw.userName !== undefined && typeof raw.userName !== 'string') {
    return null;
  }

  return {
    currency: raw.currency as CurrencyCode,
    monthlyBudget: roundMoney(raw.monthlyBudget),
    paydayDays: raw.paydayDays,
    expectedPaydayIncome: roundMoney(raw.expectedPaydayIncome),
    theme: raw.theme as ThemeMode,
    isPro: raw.isPro,
    proUnlockedAt: typeof raw.proUnlockedAt === 'string' ? raw.proUnlockedAt : undefined,
    privacyShieldDefault: raw.privacyShieldDefault,
    userName: typeof raw.userName === 'string' ? raw.userName : undefined,
  };
}

export function parseImportedLedgerJson(raw: string): ImportResult {
  if (typeof raw !== 'string' || !raw.trim()) {
    return {
      ok: false,
      error: 'The selected backup file is empty. Choose a valid Barya JSON backup.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      error:
        'This file is not valid JSON. Export a fresh Barya JSON backup and try again.',
    };
  }

  if (!isRecord(parsed)) {
    return {
      ok: false,
      error: 'Backup file format is unrecognized. Expected a Barya ledger JSON object.',
    };
  }

  if (parsed.version !== LEDGER_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported backup schema version. Barya expects version ${LEDGER_SCHEMA_VERSION}.`,
    };
  }

  if (
    !Array.isArray(parsed.wallets) ||
    !Array.isArray(parsed.transactions) ||
    !Array.isArray(parsed.utangs) ||
    !Array.isArray(parsed.bills)
  ) {
    return {
      ok: false,
      error:
        'Backup file is missing required ledger sections (wallets, transactions, utangs, or bills).',
    };
  }

  const wallets: Wallet[] = [];
  for (const item of parsed.wallets) {
    const valid = validateWallet(item);
    if (!valid) {
      return {
        ok: false,
        error: 'Backup contains an invalid wallet record and could not be imported.',
      };
    }
    wallets.push(valid);
  }

  if (wallets.length === 0) {
    return {
      ok: false,
      error: 'Backup must contain at least one wallet.',
    };
  }

  const transactions: Transaction[] = [];
  for (const item of parsed.transactions) {
    const valid = validateTransaction(item);
    if (!valid) {
      return {
        ok: false,
        error:
          'Backup contains a transaction with a missing field or non-positive amount.',
      };
    }
    transactions.push(valid);
  }

  const utangs: UtangRecord[] = [];
  for (const item of parsed.utangs) {
    const valid = validateUtang(item);
    if (!valid) {
      return {
        ok: false,
        error: 'Backup contains an invalid utang record and could not be imported.',
      };
    }
    utangs.push(valid);
  }

  const bills: RecurringBill[] = [];
  for (const item of parsed.bills) {
    const valid = validateBill(item);
    if (!valid) {
      return {
        ok: false,
        error: 'Backup contains an invalid recurring bill record.',
      };
    }
    bills.push(valid);
  }

  const settings = validateSettings(parsed.settings);
  if (!settings) {
    return {
      ok: false,
      error: 'Backup contains invalid settings values and could not be imported.',
    };
  }

  let dataMode: 'sample' | 'fresh' = 'fresh';
  if (parsed.dataMode === 'sample' || parsed.dataMode === 'fresh') {
    dataMode = parsed.dataMode;
  } else if (parsed.dataMode !== undefined) {
    return {
      ok: false,
      error: 'Backup contains an invalid data mode value.',
    };
  }

  return {
    ok: true,
    state: {
      version: LEDGER_SCHEMA_VERSION,
      wallets,
      transactions,
      utangs,
      bills,
      settings,
      dataMode,
    },
  };
}
