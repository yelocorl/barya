import {
  FREE_RUNWAY_DAYS,
  PRO_RUNWAY_DAYS,
  type BudgetHealthGrade,
  type CashflowRunway,
  type CategoryId,
  type CurrencyCode,
  type HabitChip,
  type LedgerState,
  type MathStep,
  type PipitMood,
  type RecurringBill,
  type ReminderLanguage,
  type RunwayEvent,
  type SafeToSpendBreakdown,
  type Transaction,
  type UtangDirection,
  type UtangRecord,
  type VibeSummary,
  type WalletBalanceSummary,
} from '@/types/ledger';
import {
  addDays,
  formatMoney,
  getDaysInMonth,
  getMonthKey,
  parseLocalDate,
  roundMoney,
  toLocalDateString,
} from '@/engine/money';

function calendarDayDiff(dateStrA: string, dateStrB: string): number {
  const a = parseLocalDate(dateStrA).getTime();
  const b = parseLocalDate(dateStrB).getTime();
  return Math.round((a - b) / 86_400_000);
}

function getBillAnchorDate(bill: RecurringBill, referenceDate: Date): string {
  if (bill.lastPaidDate && /^\d{4}-\d{2}-\d{2}$/.test(bill.lastPaidDate)) {
    return bill.lastPaidDate;
  }
  const year = referenceDate.getFullYear();
  const monthIdx = referenceDate.getMonth();
  const maxDay = getDaysInMonth(year, monthIdx);
  const clampedDay = Math.min(Math.max(1, Math.round(bill.dueDay)), maxDay);
  return toLocalDateString(new Date(year, monthIdx, clampedDay, 12, 0, 0, 0));
}

function billOccursOnDate(
  bill: RecurringBill,
  dateStr: string,
  currentMonthKey: string,
  referenceDate: Date,
): boolean {
  if (!bill.active || bill.amount <= 0) {
    return false;
  }

  const d = parseLocalDate(dateStr);
  const year = d.getFullYear();
  const monthIdx = d.getMonth();
  const dayOfMonth = d.getDate();
  const dateMonthKey = getMonthKey(dateStr);

  if (bill.frequency === 'monthly') {
    const clampedDue = Math.min(
      Math.max(1, Math.round(bill.dueDay)),
      getDaysInMonth(year, monthIdx),
    );
    if (dayOfMonth !== clampedDue) {
      return false;
    }
    if (dateMonthKey === currentMonthKey && bill.lastPaidMonth === currentMonthKey) {
      return false;
    }
    return true;
  }

  const stepDays = bill.frequency === 'weekly' ? 7 : 14;
  const anchor = getBillAnchorDate(bill, referenceDate);
  const diff = calendarDayDiff(dateStr, anchor);
  if (((diff % stepDays) + stepDays) % stepDays !== 0) {
    return false;
  }
  if (bill.lastPaidDate && dateStr <= bill.lastPaidDate) {
    return false;
  }
  return true;
}

function countUnpaidBillAmountForMonth(
  bill: RecurringBill,
  referenceDate: Date,
): number {
  if (!bill.active || bill.amount <= 0) {
    return 0;
  }

  const todayStr = toLocalDateString(referenceDate);
  const monthKey = getMonthKey(referenceDate);

  if (bill.frequency === 'monthly') {
    const paidThisMonth =
      bill.lastPaidMonth === monthKey ||
      (typeof bill.lastPaidDate === 'string' && getMonthKey(bill.lastPaidDate) === monthKey);
    return paidThisMonth ? 0 : roundMoney(bill.amount);
  }

  const year = referenceDate.getFullYear();
  const monthIdx = referenceDate.getMonth();
  const totalDays = getDaysInMonth(year, monthIdx);
  const stepDays = bill.frequency === 'weekly' ? 7 : 14;
  const anchor = getBillAnchorDate(bill, referenceDate);

  let remainingOccurrences = 0;
  for (let day = 1; day <= totalDays; day += 1) {
    const dateStr = toLocalDateString(new Date(year, monthIdx, day, 12, 0, 0, 0));
    const diff = calendarDayDiff(dateStr, anchor);
    if (((diff % stepDays) + stepDays) % stepDays !== 0) {
      continue;
    }
    if (bill.lastPaidDate) {
      if (dateStr > bill.lastPaidDate && dateStr >= todayStr) {
        remainingOccurrences += 1;
      }
    } else if (dateStr >= todayStr) {
      remainingOccurrences += 1;
    }
  }

  return roundMoney(remainingOccurrences * bill.amount);
}

export function calculateWalletBalances(
  state: LedgerState,
  referenceDate: Date = new Date(),
): WalletBalanceSummary[] {
  const monthKey = getMonthKey(referenceDate);
  const utangDirectionById = new Map<string, UtangDirection>();
  for (const utang of state.utangs) {
    utangDirectionById.set(utang.id, utang.direction);
  }

  return state.wallets.map((wallet) => {
    let balance = roundMoney(wallet.openingBalance);
    let monthlyInflow = 0;
    let monthlyOutflow = 0;
    let transactionCount = 0;

    for (const tx of state.transactions) {
      let delta = 0;
      let touchesWallet = false;

      switch (tx.kind) {
        case 'income':
          if (tx.walletId === wallet.id) {
            delta = tx.amount;
            touchesWallet = true;
          }
          break;
        case 'expense':
          if (tx.walletId === wallet.id) {
            delta = -tx.amount;
            touchesWallet = true;
          }
          break;
        case 'transfer':
          if (tx.walletId === wallet.id) {
            delta -= tx.amount;
            touchesWallet = true;
          }
          if (tx.toWalletId === wallet.id) {
            delta += tx.amount;
            touchesWallet = true;
          }
          break;
        case 'utang_lent':
          if (tx.walletId === wallet.id) {
            delta = -tx.amount;
            touchesWallet = true;
          }
          break;
        case 'utang_borrowed':
          if (tx.walletId === wallet.id) {
            delta = tx.amount;
            touchesWallet = true;
          }
          break;
        case 'utang_settlement':
          if (tx.walletId === wallet.id) {
            const dir =
              tx.settlementDirection ??
              (tx.utangId ? utangDirectionById.get(tx.utangId) : undefined) ??
              'owed_to_me';
            delta = dir === 'owed_to_me' ? tx.amount : -tx.amount;
            touchesWallet = true;
          }
          break;
      }

      if (touchesWallet) {
        transactionCount += 1;
        balance = roundMoney(balance + delta);

        if (getMonthKey(tx.date) === monthKey) {
          if (delta > 0) {
            monthlyInflow = roundMoney(monthlyInflow + delta);
          } else if (delta < 0) {
            monthlyOutflow = roundMoney(monthlyOutflow + Math.abs(delta));
          }
        }
      }
    }

    return {
      wallet,
      balance,
      monthlyInflow,
      monthlyOutflow,
      transactionCount,
    };
  });
}

export function calculateSafeToSpend(
  state: LedgerState,
  referenceDate: Date = new Date(),
): SafeToSpendBreakdown {
  const todayStr = toLocalDateString(referenceDate);
  const monthKey = getMonthKey(referenceDate);
  const daysInMonth = getDaysInMonth(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
  );
  const daysLeftInMonth = Math.max(1, daysInMonth - referenceDate.getDate() + 1);

  let spentBeforeToday = 0;
  let spentToday = 0;

  for (const tx of state.transactions) {
    if (tx.kind !== 'expense') continue;
    if (getMonthKey(tx.date) !== monthKey) continue;
    if (tx.date === todayStr) {
      spentToday = roundMoney(spentToday + tx.amount);
    } else if (tx.date < todayStr) {
      spentBeforeToday = roundMoney(spentBeforeToday + tx.amount);
    }
  }

  const spentThisMonth = roundMoney(spentBeforeToday + spentToday);

  let unpaidBillsRemaining = 0;
  for (const bill of state.bills) {
    unpaidBillsRemaining = roundMoney(
      unpaidBillsRemaining + countUnpaidBillAmountForMonth(bill, referenceDate),
    );
  }

  const monthlyBudget = roundMoney(Math.max(0, state.settings.monthlyBudget));
  const remainingBeforeToday = roundMoney(
    monthlyBudget - spentBeforeToday - unpaidBillsRemaining,
  );
  const dailyAllowanceToday =
    remainingBeforeToday <= 0
      ? 0
      : roundMoney(remainingBeforeToday / daysLeftInMonth);
  const remainingToday = roundMoney(dailyAllowanceToday - spentToday);
  const safeToSpendToday = Math.max(0, remainingToday);
  const remainingBudget = roundMoney(
    monthlyBudget - spentThisMonth - unpaidBillsRemaining,
  );
  const budgetUtilizationPct =
    monthlyBudget > 0
      ? Math.round(((spentThisMonth + unpaidBillsRemaining) / monthlyBudget) * 100)
      : 0;

  let status: 'healthy' | 'cautious' | 'over' = 'healthy';
  if (remainingBudget < 0 || remainingToday < 0) {
    status = 'over';
  } else if (budgetUtilizationPct >= 80) {
    status = 'cautious';
  }

  const mathSteps: MathStep[] = [
    { label: 'Monthly budget', value: monthlyBudget, unit: 'currency' },
    {
      label: 'Spent earlier this month',
      value: spentBeforeToday,
      operator: '-',
      unit: 'currency',
    },
    {
      label: 'Unpaid bills remaining this month',
      value: unpaidBillsRemaining,
      operator: '-',
      unit: 'currency',
    },
    {
      label: 'Days left this month (including today)',
      value: daysLeftInMonth,
      operator: '/',
      unit: 'days',
    },
    {
      label: 'Daily allowance today',
      value: dailyAllowanceToday,
      operator: '=',
      unit: 'currency',
    },
    {
      label: 'Spent today',
      value: spentToday,
      operator: '-',
      unit: 'currency',
    },
    {
      label: 'Safe to spend today',
      value: safeToSpendToday,
      operator: '=',
      unit: 'currency',
    },
  ];

  return {
    monthlyBudget,
    spentThisMonth,
    unpaidBillsRemaining,
    remainingBudget,
    daysLeftInMonth,
    dailyAllowanceToday,
    safeToSpendToday,
    spentToday,
    remainingToday,
    budgetUtilizationPct,
    status,
    mathSteps,
  };
}

export function calculateCashflowRunway(
  state: LedgerState,
  referenceDate: Date = new Date(),
): CashflowRunway {
  const walletSummaries = calculateWalletBalances(state, referenceDate);
  const startingLiquidBalance = roundMoney(
    walletSummaries
      .filter((s) => !s.wallet.archived && s.wallet.kind !== 'credit')
      .reduce((sum, s) => sum + s.balance, 0),
  );

  const horizonDays = PRO_RUNWAY_DAYS;
  const todayStr = toLocalDateString(referenceDate);
  const currentMonthKey = getMonthKey(referenceDate);

  const events: RunwayEvent[] = [];
  let runningBalance = startingLiquidBalance;
  let lowestProjectedBalance = startingLiquidBalance;
  let lowestBalanceDate = todayStr;

  const paydayIncome = roundMoney(Math.max(0, state.settings.expectedPaydayIncome));
  const configuredPaydays = state.settings.paydayDays.filter(
    (d) => Number.isFinite(d) && d >= 1 && d <= 31,
  );

  for (let dayOffset = 1; dayOffset <= horizonDays; dayOffset += 1) {
    const dateStr = addDays(todayStr, dayOffset);
    const d = parseLocalDate(dateStr);
    const year = d.getFullYear();
    const monthIdx = d.getMonth();
    const dayOfMonth = d.getDate();
    const daysInThatMonth = getDaysInMonth(year, monthIdx);
    const isProHorizon = dayOffset > FREE_RUNWAY_DAYS;

    const dayEvents: Omit<RunwayEvent, 'projectedBalance'>[] = [];

    // 1. Expected paydays (clamped cleanly to month's last day, deduplicated)
    if (paydayIncome > 0 && configuredPaydays.length > 0) {
      const clampedPaydays = new Set<number>(
        configuredPaydays.map((pd) =>
          Math.min(Math.max(1, Math.round(pd)), daysInThatMonth),
        ),
      );
      if (clampedPaydays.has(dayOfMonth)) {
        dayEvents.push({
          id: `payday-${dateStr}`,
          date: dateStr,
          label: 'Expected payday',
          kind: 'payday',
          delta: paydayIncome,
          isProHorizon,
        });
      }
    }

    // 2. Active recurring bills due on this date
    for (const bill of state.bills) {
      if (billOccursOnDate(bill, dateStr, currentMonthKey, referenceDate)) {
        dayEvents.push({
          id: `bill-${bill.id}-${dateStr}`,
          date: dateStr,
          label: bill.name,
          kind: 'bill',
          delta: -roundMoney(bill.amount),
          isProHorizon,
        });
      }
    }

    // 3. Open utang due dates
    for (const utang of state.utangs) {
      if (utang.status !== 'open' || utang.dueDate !== dateStr) {
        continue;
      }
      const delta =
        utang.direction === 'owed_to_me'
          ? roundMoney(utang.amount)
          : -roundMoney(utang.amount);
      const label =
        utang.direction === 'owed_to_me'
          ? `Utang due from ${utang.person}`
          : `Utang due to ${utang.person}`;
      dayEvents.push({
        id: `utang-${utang.id}-${dateStr}`,
        date: dateStr,
        label,
        kind: 'utang_due',
        delta,
        isProHorizon,
      });
    }

    for (const ev of dayEvents) {
      runningBalance = roundMoney(runningBalance + ev.delta);
      events.push({
        ...ev,
        projectedBalance: runningBalance,
      });
      if (runningBalance < lowestProjectedBalance) {
        lowestProjectedBalance = runningBalance;
        lowestBalanceDate = dateStr;
      }
    }
  }

  return {
    startingLiquidBalance,
    horizonDays,
    lowestProjectedBalance,
    lowestBalanceDate,
    endingBalance: runningBalance,
    events,
  };
}

const EVERYDAY_HABIT_CATEGORIES: ReadonlySet<CategoryId> = new Set([
  'coffee',
  'food',
  'transport',
  'leisure',
]);

export function deriveHabitChips(state: LedgerState, limit: number = 5): HabitChip[] {
  if (limit <= 0) {
    return [];
  }

  const walletById = new Map(state.wallets.map((w) => [w.id, w]));
  const groups = new Map<
    string,
    {
      frequency: number;
      latest: Transaction;
    }
  >();

  for (const tx of state.transactions) {
    if (tx.kind !== 'expense') continue;
    // Exclude monthly/recurring bills from quick daily habit chips
    if (tx.category === 'bills' || Boolean(tx.billId)) continue;
    const normalizedKey = tx.description.trim().toLowerCase();
    if (!normalizedKey) continue;

    const existing = groups.get(normalizedKey);
    if (!existing) {
      groups.set(normalizedKey, { frequency: 1, latest: tx });
    } else {
      const isNewer =
        tx.date > existing.latest.date ||
        (tx.date === existing.latest.date && tx.createdAt > existing.latest.createdAt);
      groups.set(normalizedKey, {
        frequency: existing.frequency + 1,
        latest: isNewer ? tx : existing.latest,
      });
    }
  }

  const compareEntries = (
    a: [string, { frequency: number; latest: Transaction }],
    b: [string, { frequency: number; latest: Transaction }],
  ): number => {
    if (b[1].frequency !== a[1].frequency) {
      return b[1].frequency - a[1].frequency;
    }
    const aEveryday = EVERYDAY_HABIT_CATEGORIES.has(a[1].latest.category) ? 1 : 0;
    const bEveryday = EVERYDAY_HABIT_CATEGORIES.has(b[1].latest.category) ? 1 : 0;
    if (bEveryday !== aEveryday) {
      return bEveryday - aEveryday;
    }
    if (b[1].latest.date !== a[1].latest.date) {
      return b[1].latest.date.localeCompare(a[1].latest.date);
    }
    return a[1].latest.description.localeCompare(b[1].latest.description);
  };

  const allEntries = Array.from(groups.entries());
  const recurring = allEntries
    .filter(([, entry]) => entry.frequency >= 2)
    .sort(compareEntries);

  let selected: Array<[string, { frequency: number; latest: Transaction }]>;
  if (recurring.length >= 3) {
    // Prefer true repeat habits without padding with one-off bulk errands
    selected = recurring.slice(0, limit);
  } else {
    const oneOffEveryday = allEntries
      .filter(
        ([, entry]) =>
          entry.frequency === 1 &&
          !(entry.latest.category === 'groceries' && entry.latest.amount >= 800),
      )
      .sort(compareEntries);
    const fillTarget = Math.min(limit, 3);
    selected = [...recurring, ...oneOffEveryday].slice(0, fillTarget);
    if (selected.length === 0) {
      selected = allEntries.sort(compareEntries).slice(0, fillTarget);
    }
  }

  return selected.map(([key, entry]) => {
    const { latest, frequency } = entry;
    const wallet = walletById.get(latest.walletId);
    const walletToken = wallet ? wallet.name.toLowerCase() : '';
    const prefillText = [latest.description.trim(), String(latest.amount), walletToken]
      .filter(Boolean)
      .join(' ');

    return {
      id: `habit-${key.replace(/[^a-z0-9]+/g, '-')}`,
      label: latest.description.trim(),
      prefillText,
      category: latest.category,
      walletId: latest.walletId,
      amount: roundMoney(latest.amount),
      frequency,
    };
  });
}

export function calculateLoggingStreak(
  transactions: Transaction[],
  referenceDate: Date = new Date(),
): number {
  const todayStr = toLocalDateString(referenceDate);
  const loggedDates = new Set<string>();

  for (const tx of transactions) {
    if (tx.date && tx.date <= todayStr) {
      loggedDates.add(tx.date);
    }
  }

  if (loggedDates.size === 0) {
    return 0;
  }

  const yesterdayStr = addDays(todayStr, -1);
  let cursor = '';
  if (loggedDates.has(todayStr)) {
    cursor = todayStr;
  } else if (loggedDates.has(yesterdayStr)) {
    cursor = yesterdayStr;
  } else {
    return 0;
  }

  let streak = 0;
  while (loggedDates.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  return streak;
}

export function derivePipitMood(
  breakdown: SafeToSpendBreakdown,
  streakDays: number,
  settledUtangToday: boolean,
  hourOfDay: number,
): PipitMood {
  if (
    breakdown.status === 'over' ||
    breakdown.budgetUtilizationPct >= 80 ||
    breakdown.remainingToday < 0
  ) {
    return 'cautious';
  }
  if (settledUtangToday) {
    return 'cheering';
  }
  if (streakDays >= 3 && breakdown.status === 'healthy') {
    return 'celebrating';
  }
  if (hourOfDay >= 21 || hourOfDay < 5) {
    return 'cozy';
  }
  return 'calm';
}

function getMoodCaption(mood: PipitMood): string {
  switch (mood) {
    case 'cautious':
      return 'Budget pace is tight today. Hold off on extras until things loosen up.';
    case 'cheering':
      return 'Utang settled today. Clean slate and lighter mind.';
    case 'celebrating':
      return 'Consistent logging streak and steady budget pace.';
    case 'cozy':
      return 'Quiet evening check-in. Your numbers are ready for tomorrow.';
    case 'calm':
      return 'Steady pace today. Every peso is accounted for.';
  }
}

function deriveHealthGrade(
  breakdown: SafeToSpendBreakdown,
  streakDays: number,
): BudgetHealthGrade {
  if (breakdown.status === 'over') {
    return 'Reset';
  }
  if (breakdown.budgetUtilizationPct <= 55 && streakDays >= 3) {
    return 'A+';
  }
  if (breakdown.budgetUtilizationPct <= 65) {
    return 'A';
  }
  if (breakdown.budgetUtilizationPct <= 75) {
    return 'B+';
  }
  if (breakdown.budgetUtilizationPct <= 85) {
    return 'B';
  }
  return 'C';
}

function deriveSpendingPersonality(
  topCategory: CategoryId | null,
  healthGrade: BudgetHealthGrade,
  streakDays: number,
  hasExpenses: boolean,
): string {
  if (!hasExpenses) {
    return 'Fresh Ledger Starter';
  }
  if (healthGrade === 'Reset') {
    return 'Mid-Month Rebalancer';
  }
  switch (topCategory) {
    case 'coffee':
      return 'Daily Kape Regular';
    case 'food':
      return 'Comfort Food Planner';
    case 'groceries':
      return 'Home Pantry Builder';
    case 'bills':
      return 'Bills-First Realist';
    case 'transport':
      return 'Always-in-Motion Commuter';
    case 'shopping':
      return 'Checkout Curator';
    case 'health':
      return 'Wellness-First Keeper';
    case 'leisure':
      return 'Weekend Experience Seeker';
    default:
      return streakDays >= 5 ? 'Consistent Daily Tracker' : 'Steady Peso Keeper';
  }
}

export function deriveVibeSummary(
  state: LedgerState,
  referenceDate: Date = new Date(),
): VibeSummary {
  const breakdown = calculateSafeToSpend(state, referenceDate);
  const streakDays = calculateLoggingStreak(state.transactions, referenceDate);
  const todayStr = toLocalDateString(referenceDate);
  const monthKey = getMonthKey(referenceDate);

  const monthTransactions = state.transactions.filter(
    (tx) => getMonthKey(tx.date) === monthKey,
  );
  const monthExpenses = monthTransactions.filter((tx) => tx.kind === 'expense');

  const categoryTotals = new Map<CategoryId, number>();
  for (const tx of monthExpenses) {
    const prev = categoryTotals.get(tx.category) ?? 0;
    categoryTotals.set(tx.category, roundMoney(prev + tx.amount));
  }

  let topCategory: CategoryId | null = null;
  let topCategoryAmount = 0;
  for (const [cat, total] of categoryTotals.entries()) {
    if (total > topCategoryAmount) {
      topCategory = cat;
      topCategoryAmount = total;
    }
  }

  const topCategorySharePct =
    breakdown.spentThisMonth > 0 && topCategory !== null
      ? Math.round((topCategoryAmount / breakdown.spentThisMonth) * 100)
      : 0;

  const settledUtangCount = state.utangs.filter((u) => u.status === 'settled').length;
  const settledUtangToday =
    state.transactions.some(
      (tx) => tx.kind === 'utang_settlement' && tx.date === todayStr,
    ) ||
    state.utangs.some((u) => {
      if (u.status !== 'settled' || !u.settledAt) return false;
      if (/^\d{4}-\d{2}-\d{2}$/.test(u.settledAt)) {
        return u.settledAt === todayStr;
      }
      const parsed = new Date(u.settledAt);
      return !Number.isNaN(parsed.getTime()) && toLocalDateString(parsed) === todayStr;
    });

  const mood = derivePipitMood(
    breakdown,
    streakDays,
    settledUtangToday,
    referenceDate.getHours(),
  );
  const healthGrade = deriveHealthGrade(breakdown, streakDays);
  const spendingPersonality = deriveSpendingPersonality(
    topCategory,
    healthGrade,
    streakDays,
    monthExpenses.length > 0,
  );

  return {
    streakDays,
    healthGrade,
    spendingPersonality,
    topCategory,
    topCategorySharePct,
    monthlySpent: breakdown.spentThisMonth,
    safeToSpendToday: breakdown.safeToSpendToday,
    totalTransactionsThisMonth: monthTransactions.length,
    settledUtangCount,
    mood,
    moodCaption: getMoodCaption(mood),
  };
}

export function buildUtangReminderText(
  utang: UtangRecord,
  currency: CurrencyCode,
  language: ReminderLanguage,
): string {
  const amountStr = formatMoney(utang.amount, currency);
  const reason = utang.reason.trim() || 'our split';

  if (language === 'taglish') {
    if (utang.direction === 'owed_to_me') {
      return `Hi ${utang.person}, gentle follow-up lang sa ${amountStr} for ${reason}. No rush, anytime convenient sa iyo. Salamat!`;
    }
    return `Hi ${utang.person}, heads up lang na nakalista sa akin yung ${amountStr} ko for ${reason}. Let me know kung saan pinaka-okay i-send. Salamat!`;
  }

  if (utang.direction === 'owed_to_me') {
    return `Hi ${utang.person}, just a gentle reminder about the ${amountStr} for ${reason}. No rush at all, whenever is convenient for you. Thank you!`;
  }
  return `Hi ${utang.person}, just checking in about the ${amountStr} I owe you for ${reason}. Let me know the best way to send it over. Thank you!`;
}
