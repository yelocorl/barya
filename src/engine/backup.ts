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
import {
  isValidMoneyAmount,
  isValidOpeningBalance,
  MAX_ALIASES_PER_WALLET,
  MAX_BILLS,
  MAX_RAW_INPUT_LENGTH,
  MAX_SHORT_TEXT_LENGTH,
  MAX_TRANSACTIONS,
  MAX_UTANGS,
  MAX_WALLETS,
  parseJsonSafely,
  sanitizeBoundedText,
  sanitizeCsvFormulaCell,
} from '@/engine/security';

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
  return sanitizeCsvFormulaCell(value);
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
  const cleanId = sanitizeBoundedText(raw.id, 80);
  if (!cleanId) return null;
  if (typeof raw.name !== 'string') return null;
  const cleanName = sanitizeBoundedText(raw.name, MAX_SHORT_TEXT_LENGTH);
  if (!cleanName) return null;
  if (typeof raw.kind !== 'string' || !VALID_WALLET_KINDS.has(raw.kind as WalletKind)) {
    return null;
  }
  if (typeof raw.openingBalance !== 'number' || !isValidOpeningBalance(raw.openingBalance)) {
    return null;
  }
  if (
    !Array.isArray(raw.aliases) ||
    raw.aliases.length > MAX_ALIASES_PER_WALLET ||
    !raw.aliases.every((a) => typeof a === 'string')
  ) {
    return null;
  }
  if (raw.archived !== undefined && typeof raw.archived !== 'boolean') return null;
  if (typeof raw.createdAt !== 'string' || !raw.createdAt.trim()) return null;

  return {
    id: cleanId,
    name: cleanName,
    kind: raw.kind as WalletKind,
    openingBalance: roundMoney(raw.openingBalance),
    aliases: raw.aliases
      .map((a) => sanitizeBoundedText(a, 60).toLowerCase())
      .filter(Boolean),
    archived: raw.archived,
    createdAt: sanitizeBoundedText(raw.createdAt, 64),
  };
}

function validateTransaction(raw: unknown): Transaction | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string') return null;
  const cleanId = sanitizeBoundedText(raw.id, 80);
  if (!cleanId) return null;
  if (typeof raw.kind !== 'string' || !VALID_TX_KINDS.has(raw.kind as TransactionKind)) {
    return null;
  }
  if (
    typeof raw.amount !== 'number' ||
    !isValidMoneyAmount(roundMoney(raw.amount))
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
    id: cleanId,
    kind: raw.kind as TransactionKind,
    amount: roundMoney(raw.amount),
    description: sanitizeBoundedText(raw.description, MAX_SHORT_TEXT_LENGTH),
    category: raw.category as CategoryId,
    walletId: sanitizeBoundedText(raw.walletId, 80),
    toWalletId:
      typeof raw.toWalletId === 'string'
        ? sanitizeBoundedText(raw.toWalletId, 80) || undefined
        : undefined,
    counterparty:
      typeof raw.counterparty === 'string'
        ? sanitizeBoundedText(raw.counterparty, MAX_SHORT_TEXT_LENGTH) || undefined
        : undefined,
    utangId:
      typeof raw.utangId === 'string'
        ? sanitizeBoundedText(raw.utangId, 80) || undefined
        : undefined,
    settlementDirection: raw.settlementDirection as UtangDirection | undefined,
    billId:
      typeof raw.billId === 'string'
        ? sanitizeBoundedText(raw.billId, 80) || undefined
        : undefined,
    date: raw.date,
    createdAt: sanitizeBoundedText(raw.createdAt, 64),
    rawInput:
      typeof raw.rawInput === 'string'
        ? sanitizeBoundedText(raw.rawInput, MAX_RAW_INPUT_LENGTH) || undefined
        : undefined,
  };
}

function validateUtang(raw: unknown): UtangRecord | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string') return null;
  const cleanId = sanitizeBoundedText(raw.id, 80);
  if (!cleanId) return null;
  if (typeof raw.person !== 'string') return null;
  const cleanPerson = sanitizeBoundedText(raw.person, MAX_SHORT_TEXT_LENGTH);
  if (!cleanPerson) return null;
  if (
    typeof raw.direction !== 'string' ||
    !VALID_UTANG_DIRECTIONS.has(raw.direction as UtangDirection)
  ) {
    return null;
  }
  if (
    typeof raw.amount !== 'number' ||
    !isValidMoneyAmount(roundMoney(raw.amount))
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
    id: cleanId,
    person: cleanPerson,
    direction: raw.direction as UtangDirection,
    amount: roundMoney(raw.amount),
    reason: sanitizeBoundedText(raw.reason, MAX_SHORT_TEXT_LENGTH),
    date: raw.date,
    dueDate: typeof raw.dueDate === 'string' ? raw.dueDate : undefined,
    status: raw.status as UtangStatus,
    originWalletId:
      typeof raw.originWalletId === 'string'
        ? sanitizeBoundedText(raw.originWalletId, 80) || undefined
        : undefined,
    settledAt:
      typeof raw.settledAt === 'string'
        ? sanitizeBoundedText(raw.settledAt, 64) || undefined
        : undefined,
    settledWalletId:
      typeof raw.settledWalletId === 'string'
        ? sanitizeBoundedText(raw.settledWalletId, 80) || undefined
        : undefined,
    settlementTransactionId:
      typeof raw.settlementTransactionId === 'string'
        ? sanitizeBoundedText(raw.settlementTransactionId, 80) || undefined
        : undefined,
    createdAt: sanitizeBoundedText(raw.createdAt, 64),
  };
}

function validateBill(raw: unknown): RecurringBill | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string') return null;
  const cleanId = sanitizeBoundedText(raw.id, 80);
  if (!cleanId) return null;
  if (typeof raw.name !== 'string') return null;
  const cleanName = sanitizeBoundedText(raw.name, MAX_SHORT_TEXT_LENGTH);
  if (!cleanName) return null;
  if (
    typeof raw.amount !== 'number' ||
    !isValidMoneyAmount(roundMoney(raw.amount))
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
    id: cleanId,
    name: cleanName,
    amount: roundMoney(raw.amount),
    category: raw.category as CategoryId,
    walletId: sanitizeBoundedText(raw.walletId, 80),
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
    !isValidMoneyAmount(raw.monthlyBudget, true)
  ) {
    return null;
  }
  if (
    !Array.isArray(raw.paydayDays) ||
    raw.paydayDays.length > 31 ||
    !raw.paydayDays.every(
      (d) => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 31,
    )
  ) {
    return null;
  }
  if (
    typeof raw.expectedPaydayIncome !== 'number' ||
    !isValidMoneyAmount(raw.expectedPaydayIncome, true)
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
  if (raw.proLicenseKey !== undefined && typeof raw.proLicenseKey !== 'string') {
    return null;
  }
  if (raw.userName !== undefined && typeof raw.userName !== 'string') {
    return null;
  }

  return {
    currency: raw.currency as CurrencyCode,
    monthlyBudget: roundMoney(raw.monthlyBudget),
    paydayDays: Array.from(new Set(raw.paydayDays)).sort((a, b) => a - b),
    expectedPaydayIncome: roundMoney(raw.expectedPaydayIncome),
    theme: raw.theme as ThemeMode,
    isPro: raw.isPro,
    proUnlockedAt:
      typeof raw.proUnlockedAt === 'string'
        ? sanitizeBoundedText(raw.proUnlockedAt, 64) || undefined
        : undefined,
    proLicenseKey:
      typeof raw.proLicenseKey === 'string'
        ? sanitizeBoundedText(raw.proLicenseKey, 1024) || undefined
        : undefined,
    privacyShieldDefault: raw.privacyShieldDefault,
    userName:
      typeof raw.userName === 'string'
        ? sanitizeBoundedText(raw.userName, 60) || undefined
        : undefined,
  };
}

export function parseImportedLedgerJson(raw: string): ImportResult {
  const safeParsed = parseJsonSafely(raw);
  if (!safeParsed.ok) {
    return {
      ok: false,
      error: safeParsed.error,
    };
  }
  const parsed = safeParsed.value;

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

  if (
    parsed.wallets.length > MAX_WALLETS ||
    parsed.transactions.length > MAX_TRANSACTIONS ||
    parsed.utangs.length > MAX_UTANGS ||
    parsed.bills.length > MAX_BILLS
  ) {
    return {
      ok: false,
      error: 'Backup file exceeds supported ledger record limits.',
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
