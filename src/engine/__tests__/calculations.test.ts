import { describe, expect, it } from 'vitest';
import {
  LEDGER_SCHEMA_VERSION,
  PRO_RUNWAY_DAYS,
  type LedgerState,
  type SafeToSpendBreakdown,
  type Transaction,
  type UtangRecord,
} from '@/types/ledger';
import {
  buildUtangReminderText,
  calculateCashflowRunway,
  calculateLoggingStreak,
  calculateSafeToSpend,
  calculateWalletBalances,
  deriveHabitChips,
  derivePipitMood,
  deriveVibeSummary,
} from '@/engine/calculations';
import { createSampleLedger } from '@/data/sampleLedger';

function makeBaseState(overrides?: Partial<LedgerState>): LedgerState {
  return {
    version: LEDGER_SCHEMA_VERSION,
    wallets: [
      {
        id: 'w-cash',
        name: 'Cash',
        kind: 'cash',
        openingBalance: 2000,
        aliases: ['cash'],
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'w-gcash',
        name: 'GCash',
        kind: 'ewallet',
        openingBalance: 5000,
        aliases: ['gcash'],
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'w-bpi',
        name: 'BPI',
        kind: 'bank',
        openingBalance: 10000,
        aliases: ['bpi'],
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    transactions: [],
    utangs: [],
    bills: [],
    settings: {
      currency: 'PHP',
      monthlyBudget: 20000,
      paydayDays: [15, 30],
      expectedPaydayIncome: 18000,
      theme: 'light',
      isPro: false,
      privacyShieldDefault: true,
    },
    dataMode: 'fresh',
    ...overrides,
  };
}

describe('calculateWalletBalances', () => {
  it('computes exact balances across income, expense, transfer, utang_lent, utang_borrowed, and settlements', () => {
    const state = makeBaseState({
      utangs: [
        {
          id: 'u-1',
          person: 'Mark',
          direction: 'owed_to_me',
          amount: 500,
          reason: 'Dinner',
          date: '2026-05-05',
          status: 'settled',
          originWalletId: 'w-gcash',
          settledWalletId: 'w-gcash',
          createdAt: '2026-05-05T10:00:00.000Z',
        },
        {
          id: 'u-2',
          person: 'Carlo',
          direction: 'i_owe',
          amount: 300,
          reason: 'Grab',
          date: '2026-05-06',
          status: 'settled',
          originWalletId: 'w-cash',
          settledWalletId: 'w-cash',
          createdAt: '2026-05-06T10:00:00.000Z',
        },
      ],
      transactions: [
        {
          id: 't-1',
          kind: 'income',
          amount: 15000,
          description: 'Sweldo',
          category: 'salary',
          walletId: 'w-bpi',
          date: '2026-05-01',
          createdAt: '2026-05-01T08:00:00.000Z',
        },
        {
          id: 't-2',
          kind: 'expense',
          amount: 245,
          description: 'Jollibee lunch',
          category: 'food',
          walletId: 'w-gcash',
          date: '2026-05-02',
          createdAt: '2026-05-02T12:00:00.000Z',
        },
        {
          id: 't-3',
          kind: 'transfer',
          amount: 3000,
          description: 'Transfer BPI to GCash',
          category: 'transfer',
          walletId: 'w-bpi',
          toWalletId: 'w-gcash',
          date: '2026-05-03',
          createdAt: '2026-05-03T09:00:00.000Z',
        },
        {
          id: 't-4',
          kind: 'utang_lent',
          amount: 500,
          description: 'Dinner split',
          category: 'utang',
          walletId: 'w-gcash',
          utangId: 'u-1',
          date: '2026-05-05',
          createdAt: '2026-05-05T10:00:00.000Z',
        },
        {
          id: 't-5',
          kind: 'utang_settlement',
          amount: 500,
          description: 'Mark settled Dinner',
          category: 'utang',
          walletId: 'w-gcash',
          utangId: 'u-1',
          settlementDirection: 'owed_to_me',
          date: '2026-05-08',
          createdAt: '2026-05-08T10:00:00.000Z',
        },
        {
          id: 't-6',
          kind: 'utang_borrowed',
          amount: 300,
          description: 'Grab ride',
          category: 'utang',
          walletId: 'w-cash',
          utangId: 'u-2',
          date: '2026-05-06',
          createdAt: '2026-05-06T10:00:00.000Z',
        },
        {
          id: 't-7',
          kind: 'utang_settlement',
          amount: 300,
          description: 'Paid Carlo for Grab',
          category: 'utang',
          walletId: 'w-cash',
          utangId: 'u-2',
          settlementDirection: 'i_owe',
          date: '2026-05-09',
          createdAt: '2026-05-09T10:00:00.000Z',
        },
      ],
    });

    const summaries = calculateWalletBalances(state, new Date(2026, 4, 15));
    const byId = new Map(summaries.map((s) => [s.wallet.id, s]));

    // BPI: 10000 + 15000 - 3000 = 22000
    expect(byId.get('w-bpi')?.balance).toBe(22000);
    // GCash: 5000 - 245 + 3000 - 500 + 500 = 7755
    expect(byId.get('w-gcash')?.balance).toBe(7755);
    // Cash: 2000 + 300 - 300 = 2000
    expect(byId.get('w-cash')?.balance).toBe(2000);
  });

  it('Review Focus #3: preserves settlement inflow/outflow sign via tx.settlementDirection even after utang deletion', () => {
    const state = makeBaseState({
      utangs: [], // utang records were deleted
      transactions: [
        {
          id: 't-in',
          kind: 'utang_settlement',
          amount: 750,
          description: 'Mark paid back',
          category: 'utang',
          walletId: 'w-gcash',
          utangId: 'deleted-u-1',
          settlementDirection: 'owed_to_me',
          date: '2026-05-10',
          createdAt: '2026-05-10T10:00:00.000Z',
        },
        {
          id: 't-out',
          kind: 'utang_settlement',
          amount: 400,
          description: 'Paid back Carlo',
          category: 'utang',
          walletId: 'w-cash',
          utangId: 'deleted-u-2',
          settlementDirection: 'i_owe',
          date: '2026-05-11',
          createdAt: '2026-05-11T10:00:00.000Z',
        },
      ],
    });

    const summaries = calculateWalletBalances(state, new Date(2026, 4, 15));
    const byId = new Map(summaries.map((s) => [s.wallet.id, s]));

    expect(byId.get('w-gcash')?.balance).toBe(5750);
    expect(byId.get('w-cash')?.balance).toBe(1600);
  });
});

describe('calculateSafeToSpend', () => {
  it('Review Focus #2: reduces safeToSpendToday by exactly 245 when a 245 expense is logged today (zero double-counting)', () => {
    const refDate = new Date(2026, 4, 22, 11, 0, 0); // May 22 -> 10 days left (22..31)
    const base = makeBaseState({
      transactions: [
        {
          id: 't-prior',
          kind: 'expense',
          amount: 5000,
          description: 'Groceries earlier',
          category: 'groceries',
          walletId: 'w-gcash',
          date: '2026-05-10',
          createdAt: '2026-05-10T10:00:00.000Z',
        },
      ],
      bills: [
        {
          id: 'b-1',
          name: 'Internet',
          amount: 3000,
          category: 'bills',
          walletId: 'w-bpi',
          dueDay: 25,
          frequency: 'monthly',
          active: true,
        },
      ],
    });

    const before = calculateSafeToSpend(base, refDate);
    expect(before.daysLeftInMonth).toBe(10);
    expect(before.dailyAllowanceToday).toBe(1200);
    expect(before.safeToSpendToday).toBe(1200);
    expect(before.spentToday).toBe(0);

    const withTodayExpense: LedgerState = {
      ...base,
      transactions: [
        ...base.transactions,
        {
          id: 't-today',
          kind: 'expense',
          amount: 245,
          description: 'Jollibee lunch',
          category: 'food',
          walletId: 'w-gcash',
          date: '2026-05-22',
          createdAt: '2026-05-22T12:00:00.000Z',
        },
      ],
    };

    const after = calculateSafeToSpend(withTodayExpense, refDate);
    expect(after.dailyAllowanceToday).toBe(1200);
    expect(after.spentToday).toBe(245);
    expect(after.safeToSpendToday).toBe(955);
    expect(before.safeToSpendToday - after.safeToSpendToday).toBe(245);
  });

  it('Review Focus #2: clamps cleanly to 0 on month-end (Feb 28 and Feb 29 leap year) without division by zero', () => {
    const feb28 = new Date(2026, 1, 28, 14, 0, 0);
    const overState = makeBaseState({
      settings: {
        currency: 'PHP',
        monthlyBudget: 10000,
        paydayDays: [15, 30],
        expectedPaydayIncome: 15000,
        theme: 'light',
        isPro: false,
        privacyShieldDefault: true,
      },
      transactions: [
        {
          id: 't-1',
          kind: 'expense',
          amount: 9600,
          description: 'Earlier expenses',
          category: 'food',
          walletId: 'w-gcash',
          date: '2026-02-20',
          createdAt: '2026-02-20T10:00:00.000Z',
        },
        {
          id: 't-2',
          kind: 'expense',
          amount: 700,
          description: 'Last day dinner',
          category: 'food',
          walletId: 'w-gcash',
          date: '2026-02-28',
          createdAt: '2026-02-28T13:00:00.000Z',
        },
      ],
    });

    const feb28Breakdown = calculateSafeToSpend(overState, feb28);
    expect(feb28Breakdown.daysLeftInMonth).toBe(1);
    expect(feb28Breakdown.dailyAllowanceToday).toBe(400);
    expect(feb28Breakdown.remainingToday).toBe(-300);
    expect(feb28Breakdown.safeToSpendToday).toBe(0);
    expect(feb28Breakdown.status).toBe('over');

    const feb29Leap = new Date(2024, 1, 29, 14, 0, 0);
    const leapBreakdown = calculateSafeToSpend(makeBaseState(), feb29Leap);
    expect(leapBreakdown.daysLeftInMonth).toBe(1);
    expect(leapBreakdown.safeToSpendToday).toBe(20000);
    expect(leapBreakdown.status).toBe('healthy');
  });
});

describe('calculateCashflowRunway', () => {
  it('projects 90 days, clamps payday day 30 to Feb 28, tags events beyond day 30 as isProHorizon', () => {
    const refDate = new Date(2026, 1, 10, 9, 0, 0); // 2026-02-10
    const state = makeBaseState({
      bills: [
        {
          id: 'b-rent',
          name: 'Rent',
          amount: 12000,
          category: 'bills',
          walletId: 'w-bpi',
          dueDay: 12,
          frequency: 'monthly',
          active: true,
        },
        {
          id: 'b-paid',
          name: 'Already Paid Fiber',
          amount: 1699,
          category: 'bills',
          walletId: 'w-bpi',
          dueDay: 14,
          frequency: 'monthly',
          lastPaidMonth: '2026-02',
          lastPaidDate: '2026-02-09',
          active: true,
        },
      ],
      utangs: [
        {
          id: 'u-due',
          person: 'Mark',
          direction: 'owed_to_me',
          amount: 1500,
          reason: 'Concert tickets',
          date: '2026-02-01',
          dueDate: '2026-02-20',
          status: 'open',
          createdAt: '2026-02-01T10:00:00.000Z',
        },
      ],
    });

    const runway = calculateCashflowRunway(state, refDate);
    expect(runway.horizonDays).toBe(PRO_RUNWAY_DAYS);
    expect(runway.startingLiquidBalance).toBe(17000);

    // Feb 28 clamped payday from paydayDays: [15, 30]
    const feb28Payday = runway.events.find(
      (e) => e.kind === 'payday' && e.date === '2026-02-28',
    );
    expect(feb28Payday).toBeDefined();
    expect(feb28Payday?.delta).toBe(18000);
    expect(feb28Payday?.isProHorizon).toBe(false);

    // Paid bill skipped for Feb 2026, but included in March 2026
    expect(
      runway.events.some((e) => e.label === 'Already Paid Fiber' && e.date === '2026-02-14'),
    ).toBe(false);
    expect(
      runway.events.some((e) => e.label === 'Already Paid Fiber' && e.date === '2026-03-14'),
    ).toBe(true);

    // Open utang due date appears on Feb 20
    expect(runway.events.some((e) => e.kind === 'utang_due' && e.date === '2026-02-20')).toBe(
      true,
    );

    // Events beyond day 30 are marked isProHorizon
    expect(runway.events.some((e) => e.isProHorizon)).toBe(true);

    // Lowest balance occurs on Feb 12 after Rent (-12000 -> 5000)
    expect(runway.lowestProjectedBalance).toBe(5000);
    expect(runway.lowestBalanceDate).toBe('2026-02-12');
    expect(runway.endingBalance).toBe(runway.events[runway.events.length - 1].projectedBalance);
  });
});

describe('habit chips, streak, Pipit mood, vibe summary, and reminders', () => {
  it('groups recurring entries into habit chips sorted by frequency', () => {
    const txs: Transaction[] = [
      {
        id: '1',
        kind: 'expense',
        amount: 165,
        description: 'Iced latte',
        category: 'coffee',
        walletId: 'w-gcash',
        date: '2026-05-10',
        createdAt: '2026-05-10T09:00:00.000Z',
      },
      {
        id: '2',
        kind: 'expense',
        amount: 165,
        description: 'iced latte',
        category: 'coffee',
        walletId: 'w-gcash',
        date: '2026-05-12',
        createdAt: '2026-05-12T09:00:00.000Z',
      },
      {
        id: '3',
        kind: 'expense',
        amount: 165,
        description: 'Iced latte',
        category: 'coffee',
        walletId: 'w-gcash',
        date: '2026-05-14',
        createdAt: '2026-05-14T09:00:00.000Z',
      },
      {
        id: '4',
        kind: 'expense',
        amount: 245,
        description: 'Jollibee lunch',
        category: 'food',
        walletId: 'w-cash',
        date: '2026-05-13',
        createdAt: '2026-05-13T12:00:00.000Z',
      },
      {
        id: '5',
        kind: 'expense',
        amount: 245,
        description: 'Jollibee lunch',
        category: 'food',
        walletId: 'w-cash',
        date: '2026-05-15',
        createdAt: '2026-05-15T12:00:00.000Z',
      },
    ];

    const chips = deriveHabitChips(makeBaseState({ transactions: txs }), 3);
    expect(chips).toHaveLength(2);
    expect(chips[0].label).toBe('Iced latte');
    expect(chips[0].frequency).toBe(3);
    expect(chips[0].prefillText.toLowerCase()).toContain('gcash');
    expect(chips[1].label).toBe('Jollibee lunch');
    expect(chips[1].frequency).toBe(2);
  });

  it('computes consecutive logging streak accurately', () => {
    const ref = new Date(2026, 4, 15);
    const txs: Transaction[] = [
      {
        id: '1',
        kind: 'expense',
        amount: 100,
        description: 'A',
        category: 'food',
        walletId: 'w-cash',
        date: '2026-05-13',
        createdAt: '2026-05-13T09:00:00.000Z',
      },
      {
        id: '2',
        kind: 'expense',
        amount: 100,
        description: 'B',
        category: 'food',
        walletId: 'w-cash',
        date: '2026-05-14',
        createdAt: '2026-05-14T09:00:00.000Z',
      },
      {
        id: '3',
        kind: 'expense',
        amount: 100,
        description: 'C',
        category: 'food',
        walletId: 'w-cash',
        date: '2026-05-15',
        createdAt: '2026-05-15T09:00:00.000Z',
      },
    ];
    expect(calculateLoggingStreak(txs, ref)).toBe(3);
    expect(calculateLoggingStreak([], ref)).toBe(0);
  });

  it('evaluates derivePipitMood in deterministic priority order', () => {
    const healthy: SafeToSpendBreakdown = {
      monthlyBudget: 20000,
      spentThisMonth: 5000,
      unpaidBillsRemaining: 0,
      remainingBudget: 15000,
      daysLeftInMonth: 15,
      dailyAllowanceToday: 1000,
      safeToSpendToday: 1000,
      spentToday: 0,
      remainingToday: 1000,
      budgetUtilizationPct: 25,
      status: 'healthy',
      mathSteps: [],
    };
    const over: SafeToSpendBreakdown = {
      ...healthy,
      remainingToday: -50,
      safeToSpendToday: 0,
      status: 'over',
    };

    // Priority 1: cautious overrides cheering, celebrating, and cozy
    expect(derivePipitMood(over, 10, true, 23)).toBe('cautious');
    expect(derivePipitMood({ ...healthy, budgetUtilizationPct: 82 }, 10, true, 12)).toBe(
      'cautious',
    );
    // Priority 2: cheering overrides celebrating and cozy
    expect(derivePipitMood(healthy, 10, true, 23)).toBe('cheering');
    // Priority 3: celebrating overrides cozy
    expect(derivePipitMood(healthy, 3, false, 23)).toBe('celebrating');
    // Priority 4: cozy at night
    expect(derivePipitMood(healthy, 1, false, 22)).toBe('cozy');
    expect(derivePipitMood(healthy, 1, false, 3)).toBe('cozy');
    // Priority 5: calm default
    expect(derivePipitMood(healthy, 1, false, 14)).toBe('calm');
  });

  it('derives VibeSummary without em dashes or Oops wording', () => {
    const ref = new Date(2026, 4, 15, 14, 0, 0);
    const state = makeBaseState({
      transactions: [
        {
          id: '1',
          kind: 'expense',
          amount: 165,
          description: 'Iced latte',
          category: 'coffee',
          walletId: 'w-gcash',
          date: '2026-05-15',
          createdAt: '2026-05-15T08:00:00.000Z',
        },
      ],
    });
    const vibe = deriveVibeSummary(state, ref);
    expect(vibe.topCategory).toBe('coffee');
    expect(vibe.topCategorySharePct).toBe(100);
    expect(vibe.moodCaption).not.toMatch(/—|oops/i);
    expect(vibe.spendingPersonality).not.toMatch(/—|oops/i);
  });

  it('generates polite Taglish and English utang reminders with zero em dashes', () => {
    const utang: UtangRecord = {
      id: 'u-1',
      person: 'Mark',
      direction: 'owed_to_me',
      amount: 500,
      reason: 'Samgyup dinner',
      date: '2026-05-10',
      status: 'open',
      createdAt: '2026-05-10T12:00:00.000Z',
    };

    const taglish = buildUtangReminderText(utang, 'PHP', 'taglish');
    expect(taglish).toContain('Mark');
    expect(taglish).toContain('₱500');
    expect(taglish).toContain('Samgyup dinner');
    expect(taglish).not.toContain('—');

    const english = buildUtangReminderText(utang, 'USD', 'english');
    expect(english).toContain('Mark');
    expect(english).toContain('$500');
    expect(english).toContain('Samgyup dinner');
    expect(english).not.toContain('—');
  });

  it('Day-1 regression (2027-01-01): first-run sample opens healthy with A/A+ grade and everyday-only habit chips', () => {
    const jan1 = new Date(2027, 0, 1, 10, 0, 0);
    const sample = createSampleLedger(jan1);

    const breakdown = calculateSafeToSpend(sample, jan1);
    expect(breakdown.spentToday).toBe(145);
    expect(breakdown.safeToSpendToday).toBeGreaterThan(0);
    expect(breakdown.status).toBe('healthy');

    const vibe = deriveVibeSummary(sample, jan1);
    expect(vibe.healthGrade).not.toBe('Reset');
    expect(['A+', 'A']).toContain(vibe.healthGrade);
    expect(vibe.mood).toBe('celebrating');
    expect(vibe.streakDays).toBeGreaterThanOrEqual(3);

    const chips = deriveHabitChips(sample, 5);
    expect(chips.length).toBeGreaterThanOrEqual(3);
    expect(chips.every((chip) => chip.category !== 'bills')).toBe(true);
    expect(chips.map((chip) => chip.label)).not.toContain('Meralco');
    expect(chips.map((chip) => chip.label)).not.toContain('Puregold groceries');
    expect(chips.map((chip) => chip.label)).toEqual(
      expect.arrayContaining(['Iced latte', 'Angkas to office', 'Jollibee lunch']),
    );
  });

  it('deriveHabitChips excludes recurring bill payments even when repeated', () => {
    const txs: Transaction[] = [
      {
        id: 'b-1',
        kind: 'expense',
        amount: 3200,
        description: 'Meralco',
        category: 'bills',
        walletId: 'w-bpi',
        billId: 'bill-meralco',
        date: '2026-04-10',
        createdAt: '2026-04-10T09:00:00.000Z',
      },
      {
        id: 'b-2',
        kind: 'expense',
        amount: 3250,
        description: 'Meralco',
        category: 'bills',
        walletId: 'w-bpi',
        billId: 'bill-meralco',
        date: '2026-05-10',
        createdAt: '2026-05-10T09:00:00.000Z',
      },
      {
        id: 'c-1',
        kind: 'expense',
        amount: 145,
        description: 'Iced coffee',
        category: 'coffee',
        walletId: 'w-gcash',
        date: '2026-05-12',
        createdAt: '2026-05-12T08:00:00.000Z',
      },
    ];

    const chips = deriveHabitChips(makeBaseState({ transactions: txs }), 5);
    expect(chips.map((c) => c.label)).toEqual(['Iced coffee']);
  });
});
