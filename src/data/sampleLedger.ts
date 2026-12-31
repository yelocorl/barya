import {
  LEDGER_SCHEMA_VERSION,
  type CurrencyCode,
  type LedgerState,
  type RecurringBill,
  type Transaction,
  type UtangRecord,
  type Wallet,
} from '@/types/ledger';
import { addDays, getMonthKey, toLocalDateString } from '@/engine/money';

function createStarterWallets(
  referenceDate: Date,
  openingBalances: { cash: number; gcash: number; bpi: number },
): Wallet[] {
  const createdAt = referenceDate.toISOString();
  return [
    {
      id: 'w-cash',
      name: 'Cash',
      kind: 'cash',
      openingBalance: openingBalances.cash,
      aliases: ['cash', 'pitaka', 'wallet'],
      createdAt,
    },
    {
      id: 'w-gcash',
      name: 'GCash',
      kind: 'ewallet',
      openingBalance: openingBalances.gcash,
      aliases: ['gcash', 'g-cash'],
      createdAt,
    },
    {
      id: 'w-bpi',
      name: 'BPI',
      kind: 'bank',
      openingBalance: openingBalances.bpi,
      aliases: ['bpi', 'bank'],
      createdAt,
    },
  ];
}

function clampToMonthStart(dateStr: string, monthKey: string): string {
  const firstOfMonth = `${monthKey}-01`;
  return dateStr < firstOfMonth ? firstOfMonth : dateStr;
}

export function createSampleLedger(referenceDate: Date = new Date()): LedgerState {
  const todayStr = toLocalDateString(referenceDate);
  const monthKey = getMonthKey(referenceDate);
  const createdIso = referenceDate.toISOString();

  const d0 = todayStr;
  const d1 = addDays(todayStr, -1);
  const d2 = addDays(todayStr, -2);
  const d3 = clampToMonthStart(addDays(todayStr, -3), monthKey);
  const d5 = clampToMonthStart(addDays(todayStr, -5), monthKey);
  const d7 = clampToMonthStart(addDays(todayStr, -7), monthKey);
  const lastWeekDay = addDays(todayStr, -8);

  const wallets = createStarterWallets(referenceDate, {
    cash: 2400,
    gcash: 5800,
    bpi: 16500,
  });

  const utangs: UtangRecord[] = [
    {
      id: 'u-sample-mark',
      person: 'Mark',
      direction: 'owed_to_me',
      amount: 500,
      reason: 'Samgyup dinner split',
      date: d3,
      dueDate: addDays(todayStr, 5),
      status: 'open',
      originWalletId: 'w-gcash',
      createdAt: createdIso,
    },
    {
      id: 'u-sample-ana',
      person: 'Ana',
      direction: 'owed_to_me',
      amount: 320,
      reason: 'Zus coffee run',
      date: d5,
      status: 'settled',
      originWalletId: 'w-gcash',
      settledAt: d1,
      settledWalletId: 'w-gcash',
      settlementTransactionId: 'tx-sample-utang-settle-ana',
      createdAt: createdIso,
    },
    {
      id: 'u-sample-carlo',
      person: 'Carlo',
      direction: 'i_owe',
      amount: 450,
      reason: 'Grab airport share',
      date: d2,
      dueDate: addDays(todayStr, 7),
      status: 'open',
      createdAt: createdIso,
    },
  ];

  const bills: RecurringBill[] = [
    {
      id: 'bill-sample-meralco',
      name: 'Meralco',
      amount: 3200,
      category: 'bills',
      walletId: 'w-bpi',
      dueDay: 10,
      frequency: 'monthly',
      lastPaidMonth: monthKey,
      lastPaidDate: d5,
      active: true,
    },
    {
      id: 'bill-sample-pldt',
      name: 'PLDT Fiber',
      amount: 1699,
      category: 'bills',
      walletId: 'w-bpi',
      dueDay: 22,
      frequency: 'monthly',
      active: true,
    },
    {
      id: 'bill-sample-rent',
      name: 'Rent',
      amount: 9500,
      category: 'bills',
      walletId: 'w-bpi',
      dueDay: 28,
      frequency: 'monthly',
      active: true,
    },
    {
      id: 'bill-sample-spotify',
      name: 'Spotify',
      amount: 149,
      category: 'bills',
      walletId: 'w-gcash',
      dueDay: 25,
      frequency: 'monthly',
      active: true,
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'tx-sample-today-coffee',
      kind: 'expense',
      amount: 165,
      description: 'Iced latte',
      category: 'coffee',
      walletId: 'w-gcash',
      date: d0,
      createdAt: createdIso,
      rawInput: 'iced latte 165 gcash',
    },
    {
      id: 'tx-sample-today-angkas',
      kind: 'expense',
      amount: 120,
      description: 'Angkas to office',
      category: 'transport',
      walletId: 'w-cash',
      date: d0,
      createdAt: createdIso,
      rawInput: 'angkas to office 120 cash',
    },
    {
      id: 'tx-sample-d1-jollibee',
      kind: 'expense',
      amount: 245,
      description: 'Jollibee lunch',
      category: 'food',
      walletId: 'w-gcash',
      date: d1,
      createdAt: createdIso,
      rawInput: 'Jollibee lunch 245 gcash',
    },
    {
      id: 'tx-sample-utang-settle-ana',
      kind: 'utang_settlement',
      amount: 320,
      description: 'Ana settled Zus coffee run',
      category: 'utang',
      walletId: 'w-gcash',
      counterparty: 'Ana',
      utangId: 'u-sample-ana',
      settlementDirection: 'owed_to_me',
      date: d1,
      createdAt: createdIso,
    },
    {
      id: 'tx-sample-d2-coffee',
      kind: 'expense',
      amount: 165,
      description: 'Iced latte',
      category: 'coffee',
      walletId: 'w-gcash',
      date: d2,
      createdAt: createdIso,
      rawInput: 'iced latte 165 gcash',
    },
    {
      id: 'tx-sample-d2-angkas',
      kind: 'expense',
      amount: 120,
      description: 'Angkas to office',
      category: 'transport',
      walletId: 'w-cash',
      date: d2,
      createdAt: createdIso,
    },
    {
      id: 'tx-sample-d3-utang-mark',
      kind: 'utang_lent',
      amount: 500,
      description: 'Samgyup dinner split',
      category: 'utang',
      walletId: 'w-gcash',
      counterparty: 'Mark',
      utangId: 'u-sample-mark',
      date: d3,
      createdAt: createdIso,
      rawInput: 'utang ni Mark 500 samgyup dinner split gcash',
    },
    {
      id: 'tx-sample-d3-groceries',
      kind: 'expense',
      amount: 1450,
      description: 'Puregold groceries',
      category: 'groceries',
      walletId: 'w-bpi',
      date: d3,
      createdAt: createdIso,
      rawInput: 'puregold groceries 1450 bpi',
    },
    {
      id: 'tx-sample-d5-meralco',
      kind: 'expense',
      amount: 3200,
      description: 'Meralco',
      category: 'bills',
      walletId: 'w-bpi',
      billId: 'bill-sample-meralco',
      date: d5,
      createdAt: createdIso,
      rawInput: 'paid Meralco 3200 bpi',
    },
    {
      id: 'tx-sample-d5-jollibee',
      kind: 'expense',
      amount: 245,
      description: 'Jollibee lunch',
      category: 'food',
      walletId: 'w-gcash',
      date: d5,
      createdAt: createdIso,
    },
    {
      id: 'tx-sample-d7-sweldo',
      kind: 'income',
      amount: 22000,
      description: 'Sweldo payday',
      category: 'salary',
      walletId: 'w-bpi',
      date: d7,
      createdAt: createdIso,
      rawInput: 'sweldo 22k bpi',
    },
    {
      id: 'tx-sample-lastweek-coffee',
      kind: 'expense',
      amount: 165,
      description: 'Iced latte',
      category: 'coffee',
      walletId: 'w-gcash',
      date: lastWeekDay,
      createdAt: createdIso,
    },
    {
      id: 'tx-sample-lastweek-palengke',
      kind: 'expense',
      amount: 880,
      description: 'Palengke produce',
      category: 'groceries',
      walletId: 'w-cash',
      date: lastWeekDay,
      createdAt: createdIso,
    },
  ];

  return {
    version: LEDGER_SCHEMA_VERSION,
    wallets,
    transactions,
    utangs,
    bills,
    settings: {
      currency: 'PHP',
      monthlyBudget: 24000,
      paydayDays: [15, 30],
      expectedPaydayIncome: 22000,
      theme: 'light',
      isPro: false,
      privacyShieldDefault: true,
    },
    dataMode: 'sample',
  };
}

export function createFreshLedger(
  referenceDate: Date = new Date(),
  currency: CurrencyCode = 'PHP',
): LedgerState {
  const wallets = createStarterWallets(referenceDate, {
    cash: 0,
    gcash: 0,
    bpi: 0,
  });

  return {
    version: LEDGER_SCHEMA_VERSION,
    wallets,
    transactions: [],
    utangs: [],
    bills: [],
    settings: {
      currency,
      monthlyBudget: currency === 'USD' ? 1200 : 20000,
      paydayDays: [15, 30],
      expectedPaydayIncome: currency === 'USD' ? 1500 : 20000,
      theme: 'light',
      isPro: false,
      privacyShieldDefault: true,
    },
    dataMode: 'fresh',
  };
}
