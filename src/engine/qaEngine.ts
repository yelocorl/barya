import {
  CATEGORY_META,
  type CategoryId,
  type LedgerState,
  type QaAnswer,
  type QaCitation,
  type Transaction,
} from '@/types/ledger';
import {
  calculateSafeToSpend,
  calculateWalletBalances,
} from '@/engine/calculations';
import {
  addDays,
  formatMoney,
  getMonthKey,
  roundMoney,
  toLocalDateString,
} from '@/engine/money';

export const SUGGESTED_QUESTIONS: readonly string[] = [
  'How much did I spend on coffee this month?',
  'Can I afford a 3500 purchase?',
  'Who still owes me money?',
  'Compare this week vs last week',
] as const;

const CATEGORY_QUERY_TERMS: ReadonlyArray<{
  category: CategoryId;
  terms: readonly string[];
}> = [
  { category: 'coffee', terms: ['coffee', 'kape', 'drinks', 'milktea', 'milk tea'] },
  { category: 'food', terms: ['food', 'dining', 'pagkain', 'meals', 'lunch', 'dinner'] },
  { category: 'groceries', terms: ['groceries', 'grocery', 'palengke', 'market'] },
  { category: 'transport', terms: ['transport', 'commute', 'pamasahe', 'fare', 'rides'] },
  { category: 'bills', terms: ['bills', 'bill', 'utilities'] },
  { category: 'shopping', terms: ['shopping', 'supplies'] },
  { category: 'health', terms: ['health', 'pharmacy', 'medicine', 'gamot'] },
  { category: 'leisure', terms: ['leisure', 'hangouts', 'entertainment'] },
  { category: 'utang', terms: ['utang', 'debt', 'loans'] },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWord(text: string, term: string): boolean {
  const re = new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}([^a-z0-9]|$)`, 'i');
  return re.test(text);
}

function getMondayStart(referenceDate: Date): string {
  const todayStr = toLocalDateString(referenceDate);
  const dayOfWeek = referenceDate.getDay();
  const offsetFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  return addDays(todayStr, -offsetFromMonday);
}

function getPreviousMonthKey(referenceDate: Date): string {
  const prev = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - 1, 1, 12, 0, 0);
  return getMonthKey(prev);
}

function extractPositiveAmountFromQuery(question: string): number | null {
  const tokens = question.trim().split(/\s+/);
  const tokenRe =
    /^(₱|php|p|\$)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(k|m|php|pesos|peso|usd)?$/i;

  for (const rawTok of tokens) {
    const cleaned = rawTok.replace(/^[([{"']+/, '').replace(/[)\]}"',.!?;:]+$/, '');
    if (!cleaned || cleaned.includes('/') || cleaned.includes(':')) continue;
    const m = tokenRe.exec(cleaned);
    if (!m) continue;
    const numStr = (m[3] ? `${m[2]}.${m[3]}` : m[2]).replace(/,/g, '');
    const base = Number(numStr);
    if (!Number.isFinite(base) || base <= 0) continue;
    const suffix = m[4]?.toLowerCase();
    if (suffix === 'k') return roundMoney(base * 1000);
    if (suffix === 'm') return roundMoney(base * 1_000_000);
    return roundMoney(base);
  }
  return null;
}

function toTxCitation(tx: Transaction, walletNames: Map<string, string>): QaCitation {
  return {
    id: tx.id,
    date: tx.date,
    label: tx.description,
    amount: tx.amount,
    meta: walletNames.get(tx.walletId) ?? CATEGORY_META[tx.category].shortLabel,
  };
}

function extractSpendSubject(question: string): string | null {
  const match = /\b(?:on|sa|for)\s+([a-z0-9\s'-]+?)(?:\?|\.|,|$)/i.exec(question);
  if (!match) {
    return null;
  }
  const cleaned = match[1]
    .replace(
      /\b(this\s+month|last\s+month|this\s+week|last\s+week|today|ngayon|ngayong\s+buwan|nakaraang\s+buwan|ngayong\s+linggo)\b/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

function detectCategoryQuery(text: string): CategoryId | null {
  const lower = text.toLowerCase();
  for (const group of CATEGORY_QUERY_TERMS) {
    for (const term of group.terms) {
      if (hasWord(lower, term)) {
        return group.category;
      }
    }
  }
  return null;
}

export function answerQuestion(
  question: string,
  state: LedgerState,
  referenceDate: Date = new Date(),
): QaAnswer {
  const trimmed = question.trim();
  const lower = trimmed.toLowerCase();
  const currency = state.settings.currency;
  const todayStr = toLocalDateString(referenceDate);
  const currentMonthKey = getMonthKey(referenceDate);
  const walletNames = new Map(state.wallets.map((w) => [w.id, w.name]));

  // 1. Safe to spend today
  if (
    /\b(safe\s+to\s+spend|spend\s+today|can\s+i\s+spend\s+today|pwede(?:ng)?\s+gastusin|gastusin\s+ngayon|daily\s+(?:budget|allowance)|budget\s+(?:for\s+)?today|magkano\s+pwede)\b/i.test(
      lower,
    )
  ) {
    const breakdown = calculateSafeToSpend(state, referenceDate);
    const todayExpenses = state.transactions
      .filter((tx) => tx.kind === 'expense' && tx.date === todayStr)
      .slice(0, 6);

    return {
      question: trimmed,
      intent: 'safe_today',
      headline: `You can safely spend ${formatMoney(breakdown.safeToSpendToday, currency)} today.`,
      detail: `Your daily allowance is ${formatMoney(breakdown.dailyAllowanceToday, currency)} across ${breakdown.daysLeftInMonth} remaining day(s) this month, and you have spent ${formatMoney(breakdown.spentToday, currency)} today.`,
      metricLabel: 'Safe to spend today',
      metricValue: formatMoney(breakdown.safeToSpendToday, currency),
      citations: todayExpenses.map((tx) => toTxCitation(tx, walletNames)),
      suggestedFollowUps: [
        'What are my biggest expenses this month?',
        'Can I afford a 1500 purchase?',
      ],
    };
  }

  // 2. Affordability check
  if (
    /\b(can\s+i\s+afford|afford|kaya\s+ba|kasya\s+ba|pasok\s+ba\s+sa\s+budget)\b/i.test(
      lower,
    )
  ) {
    const target = extractPositiveAmountFromQuery(trimmed);
    const breakdown = calculateSafeToSpend(state, referenceDate);
    const activeLiquidWallets = calculateWalletBalances(state, referenceDate).filter(
      (s) => !s.wallet.archived && s.wallet.kind !== 'credit',
    );
    const liquidBalance = roundMoney(
      activeLiquidWallets.reduce((sum, s) => sum + s.balance, 0),
    );

    if (target === null) {
      return {
        question: trimmed,
        intent: 'affordability',
        headline:
          'Add an amount to check affordability, such as Can I afford a 3500 purchase?',
        detail:
          'Barya compares your amount against both your remaining monthly budget and liquid wallet balances.',
        metricLabel: 'Remaining budget',
        metricValue: formatMoney(breakdown.remainingBudget, currency),
        citations: activeLiquidWallets.map((s) => ({
          id: s.wallet.id,
          date: todayStr,
          label: s.wallet.name,
          amount: s.balance,
          meta: 'Liquid wallet',
        })),
        suggestedFollowUps: ['Can I afford a 2500 purchase?', 'How much can I spend today?'],
      };
    }

    const targetStr = formatMoney(target, currency);
    let headline: string;
    let detail: string;

    if (target <= breakdown.remainingBudget && target <= liquidBalance) {
      if (target <= breakdown.safeToSpendToday) {
        headline = `Yes, ${targetStr} fits comfortably inside today's safe spend.`;
      } else {
        headline = `Yes, ${targetStr} fits within your remaining monthly budget.`;
      }
      detail = `After ${targetStr}, you keep ${formatMoney(roundMoney(breakdown.remainingBudget - target), currency)} in monthly budget and ${formatMoney(roundMoney(liquidBalance - target), currency)} across liquid wallets.`;
    } else if (target <= liquidBalance) {
      headline = `Caution: ${targetStr} goes over your remaining monthly budget.`;
      detail = `Your liquid wallets hold ${formatMoney(liquidBalance, currency)}, but only ${formatMoney(Math.max(0, breakdown.remainingBudget), currency)} remains in your monthly budget after unpaid bills.`;
    } else {
      headline = `Not right now: ${targetStr} is above your available liquid balance.`;
      detail = `Your active liquid wallets currently hold ${formatMoney(liquidBalance, currency)}, with ${formatMoney(breakdown.remainingBudget, currency)} left in your monthly budget.`;
    }

    return {
      question: trimmed,
      intent: 'affordability',
      headline,
      detail,
      metricLabel: 'Remaining budget',
      metricValue: formatMoney(breakdown.remainingBudget, currency),
      citations: activeLiquidWallets.map((s) => ({
        id: s.wallet.id,
        date: todayStr,
        label: s.wallet.name,
        amount: s.balance,
        meta: 'Liquid wallet',
      })),
      suggestedFollowUps: ['How much can I spend today?', 'Who still owes me money?'],
    };
  }

  // 3. Utang summary
  if (
    /\b(utang|owes\s+me|owe\s+me|who\s+(?:still\s+)?owes|sino\s+(?:ang\s+)?may\s+utang|i\s+owe|magkano\s+utang|debt|iou|pautang)\b/i.test(
      lower,
    )
  ) {
    const owedToMe = state.utangs.filter(
      (u) => u.status === 'open' && u.direction === 'owed_to_me',
    );
    const iOwe = state.utangs.filter(
      (u) => u.status === 'open' && u.direction === 'i_owe',
    );
    const totalOwedToMe = roundMoney(owedToMe.reduce((sum, u) => sum + u.amount, 0));
    const totalIOwe = roundMoney(iOwe.reduce((sum, u) => sum + u.amount, 0));

    const asksIOwe = /\b(utang\s+ko|i\s+owe|babayaran\s+ko)\b/i.test(lower);
    const asksOwedToMe =
      /\b(owes\s+me|owe\s+me|who\s+(?:still\s+)?owes|sino\s+(?:ang\s+)?may\s+utang|may\s+utang\s+sa\s*akin|may\s+utang\s+sakin)\b/i.test(
        lower,
      );

    if (asksIOwe && !asksOwedToMe) {
      return {
        question: trimmed,
        intent: 'utang_summary',
        headline:
          iOwe.length > 0
            ? `You currently owe ${formatMoney(totalIOwe, currency)} across ${iOwe.length} open utang record(s).`
            : 'You have no open utang to pay right now.',
        detail: `Owed to you: ${formatMoney(totalOwedToMe, currency)} (${owedToMe.length} open). You owe: ${formatMoney(totalIOwe, currency)} (${iOwe.length} open).`,
        metricLabel: 'Total I owe',
        metricValue: formatMoney(totalIOwe, currency),
        citations: iOwe.map((u) => ({
          id: u.id,
          date: u.date,
          label: u.person,
          amount: u.amount,
          meta: u.reason,
        })),
        suggestedFollowUps: ['Who still owes me money?', 'How much is left in my wallets?'],
      };
    }

    if (asksOwedToMe && !asksIOwe) {
      return {
        question: trimmed,
        intent: 'utang_summary',
        headline:
          owedToMe.length > 0
            ? `${owedToMe.length} ${owedToMe.length === 1 ? 'person owes' : 'people owe'} you ${formatMoney(totalOwedToMe, currency)} right now.`
            : 'Nobody has an open utang with you right now.',
        detail: `Owed to you: ${formatMoney(totalOwedToMe, currency)} (${owedToMe.length} open). You owe: ${formatMoney(totalIOwe, currency)} (${iOwe.length} open).`,
        metricLabel: 'Total owed to you',
        metricValue: formatMoney(totalOwedToMe, currency),
        citations: owedToMe.map((u) => ({
          id: u.id,
          date: u.date,
          label: u.person,
          amount: u.amount,
          meta: u.reason,
        })),
        suggestedFollowUps: ['Magkano utang ko?', 'How much can I spend today?'],
      };
    }

    const allOpen = [...owedToMe, ...iOwe];
    return {
      question: trimmed,
      intent: 'utang_summary',
      headline: `Owed to you: ${formatMoney(totalOwedToMe, currency)}. You owe: ${formatMoney(totalIOwe, currency)}.`,
      detail: `${allOpen.length} open utang record(s) currently tracked in your ledger.`,
      metricLabel: 'Net utang position',
      metricValue: formatMoney(roundMoney(totalOwedToMe - totalIOwe), currency, {
        signed: true,
      }),
      citations: allOpen.map((u) => ({
        id: u.id,
        date: u.date,
        label: u.person,
        amount: u.amount,
        meta: `${u.direction === 'owed_to_me' ? 'Owed to you' : 'You owe'}: ${u.reason}`,
      })),
      suggestedFollowUps: ['How much can I spend today?', 'How much is left in my wallets?'],
    };
  }

  // 4. Week comparison (Monday-anchored)
  if (
    /\b(compare.*week|this\s+week\s+vs\s+last\s+week|week\s+vs\s+last|last\s+week|nakaraang\s+linggo|mas\s+magastos.*week)\b/i.test(
      lower,
    )
  ) {
    const thisWeekStart = getMondayStart(referenceDate);
    const thisWeekEnd = addDays(thisWeekStart, 6);
    const lastWeekStart = addDays(thisWeekStart, -7);
    const lastWeekEnd = addDays(thisWeekStart, -1);

    const thisWeekTxs = state.transactions.filter(
      (tx) => tx.kind === 'expense' && tx.date >= thisWeekStart && tx.date <= thisWeekEnd,
    );
    const lastWeekTxs = state.transactions.filter(
      (tx) => tx.kind === 'expense' && tx.date >= lastWeekStart && tx.date <= lastWeekEnd,
    );

    const thisWeekTotal = roundMoney(
      thisWeekTxs.reduce((sum, tx) => sum + tx.amount, 0),
    );
    const lastWeekTotal = roundMoney(
      lastWeekTxs.reduce((sum, tx) => sum + tx.amount, 0),
    );
    const delta = roundMoney(thisWeekTotal - lastWeekTotal);
    const pctDelta =
      lastWeekTotal > 0 ? Math.round((delta / lastWeekTotal) * 100) : null;

    let headline: string;
    if (delta > 0) {
      headline = `You spent ${formatMoney(delta, currency)} more this week${pctDelta !== null ? ` (+${pctDelta}%)` : ''}.`;
    } else if (delta < 0) {
      headline = `You spent ${formatMoney(Math.abs(delta), currency)} less this week${pctDelta !== null ? ` (${pctDelta}%)` : ''}.`;
    } else {
      headline = `Your spending matches last week at ${formatMoney(thisWeekTotal, currency)}.`;
    }

    const topThisWeek = [...thisWeekTxs]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);

    return {
      question: trimmed,
      intent: 'week_comparison',
      headline,
      detail: `This week (${thisWeekStart} to ${thisWeekEnd}): ${formatMoney(thisWeekTotal, currency)} across ${thisWeekTxs.length} expense(s). Last week (${lastWeekStart} to ${lastWeekEnd}): ${formatMoney(lastWeekTotal, currency)} across ${lastWeekTxs.length} expense(s).`,
      metricLabel: 'Week-over-week change',
      metricValue: formatMoney(delta, currency, { signed: true }),
      citations: topThisWeek.map((tx) => toTxCitation(tx, walletNames)),
      suggestedFollowUps: [
        'What are my biggest expenses this month?',
        'How much did I spend on coffee this month?',
      ],
    };
  }

  // 5. Top expenses
  if (
    /\b(biggest|largest|top\s+expense|top\s+spending|highest\s+expense|saan\s+napunta|pinakamalaking\s+gastos|most\s+expensive|where\s+did\s+my\s+money\s+go)\b/i.test(
      lower,
    )
  ) {
    const monthExpenses = state.transactions.filter(
      (tx) => tx.kind === 'expense' && getMonthKey(tx.date) === currentMonthKey,
    );

    if (monthExpenses.length === 0) {
      return {
        question: trimmed,
        intent: 'top_expenses',
        headline: 'No expenses recorded yet this month.',
        detail: 'Log your first expense in the Quick-Log bar to see your biggest items.',
        citations: [],
        suggestedFollowUps: ['How much can I spend today?', 'How much is left in my wallets?'],
      };
    }

    const sorted = [...monthExpenses].sort((a, b) => b.amount - a.amount);
    const top5 = sorted.slice(0, 5);
    const totalSpend = roundMoney(monthExpenses.reduce((sum, tx) => sum + tx.amount, 0));

    const catTotals = new Map<CategoryId, number>();
    for (const tx of monthExpenses) {
      catTotals.set(tx.category, roundMoney((catTotals.get(tx.category) ?? 0) + tx.amount));
    }
    let topCat: CategoryId = top5[0].category;
    let topCatAmount = 0;
    for (const [cat, total] of catTotals.entries()) {
      if (total > topCatAmount) {
        topCat = cat;
        topCatAmount = total;
      }
    }
    const topCatShare = totalSpend > 0 ? Math.round((topCatAmount / totalSpend) * 100) : 0;

    return {
      question: trimmed,
      intent: 'top_expenses',
      headline: `Your largest expense this month is ${top5[0].description} at ${formatMoney(top5[0].amount, currency)}.`,
      detail: `Top category is ${CATEGORY_META[topCat].label} (${topCatShare}% of ${formatMoney(totalSpend, currency)} spent this month).`,
      metricLabel: 'Largest expense',
      metricValue: formatMoney(top5[0].amount, currency),
      citations: top5.map((tx) => ({
        id: tx.id,
        date: tx.date,
        label: tx.description,
        amount: tx.amount,
        meta: CATEGORY_META[tx.category].shortLabel,
      })),
      suggestedFollowUps: ['Compare this week vs last week', 'How much can I spend today?'],
    };
  }

  // 6. Wallet balances
  const isSpendPhrasing =
    /\b(spend|spent|gastos|ginastos|spending)\b/i.test(lower);
  const isWalletPhrasing =
    /\b(wallet|wallets|balance|balances|laman|left\s+in|natira\s+sa|remaining\s+in)\b/i.test(
      lower,
    );

  if (isWalletPhrasing && !isSpendPhrasing) {
    const activeSummaries = calculateWalletBalances(state, referenceDate).filter(
      (s) => !s.wallet.archived,
    );
    const matchedSummary = activeSummaries.find((s) => {
      const terms = [s.wallet.name, ...s.wallet.aliases];
      return terms.some((t) => t.trim().length > 0 && hasWord(lower, t.trim().toLowerCase()));
    });

    if (matchedSummary) {
      const recentForWallet = state.transactions
        .filter(
          (tx) =>
            tx.walletId === matchedSummary.wallet.id ||
            (tx.kind === 'transfer' && tx.toWalletId === matchedSummary.wallet.id),
        )
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5);

      return {
        question: trimmed,
        intent: 'wallet_balances',
        headline: `${matchedSummary.wallet.name} currently has ${formatMoney(matchedSummary.balance, currency)}.`,
        detail: `This month: ${formatMoney(matchedSummary.monthlyInflow, currency)} inflow and ${formatMoney(matchedSummary.monthlyOutflow, currency)} outflow across ${matchedSummary.transactionCount} transaction(s).`,
        metricLabel: `${matchedSummary.wallet.name} balance`,
        metricValue: formatMoney(matchedSummary.balance, currency),
        citations: [
          {
            id: matchedSummary.wallet.id,
            date: todayStr,
            label: matchedSummary.wallet.name,
            amount: matchedSummary.balance,
            meta: `${matchedSummary.wallet.kind} wallet`,
          },
          ...recentForWallet.map((tx) => toTxCitation(tx, walletNames)),
        ],
        suggestedFollowUps: ['How much can I spend today?', 'Can I afford a 2500 purchase?'],
      };
    }

    const liquidTotal = roundMoney(
      activeSummaries
        .filter((s) => s.wallet.kind !== 'credit')
        .reduce((sum, s) => sum + s.balance, 0),
    );
    return {
      question: trimmed,
      intent: 'wallet_balances',
      headline: `Your active liquid wallets hold ${formatMoney(liquidTotal, currency)} in total.`,
      detail: `Tracking ${activeSummaries.length} active wallet(s) on this device.`,
      metricLabel: 'Total liquid balance',
      metricValue: formatMoney(liquidTotal, currency),
      citations: activeSummaries.map((s) => ({
        id: s.wallet.id,
        date: todayStr,
        label: s.wallet.name,
        amount: s.balance,
        meta: `${s.wallet.kind} wallet`,
      })),
      suggestedFollowUps: ['How much can I spend today?', 'Who still owes me money?'],
    };
  }

  // 7. Spend by category or merchant keyword
  if (
    isSpendPhrasing ||
    /\b(magkano\s+(?:ang\s+)?(?:sa|for))\b/i.test(lower)
  ) {
    let timeframeLabel = 'this month';
    let scopedExpenses: Transaction[];

    if (/\b(today|ngayon)\b/i.test(lower) && !/\bngayong\s+(buwan|linggo)\b/i.test(lower)) {
      timeframeLabel = 'today';
      scopedExpenses = state.transactions.filter(
        (tx) => tx.kind === 'expense' && tx.date === todayStr,
      );
    } else if (/\b(last\s+month|nakaraang\s+buwan)\b/i.test(lower)) {
      timeframeLabel = 'last month';
      const prevKey = getPreviousMonthKey(referenceDate);
      scopedExpenses = state.transactions.filter(
        (tx) => tx.kind === 'expense' && getMonthKey(tx.date) === prevKey,
      );
    } else if (/\b(this\s+week|ngayong\s+linggo)\b/i.test(lower)) {
      timeframeLabel = 'this week';
      const weekStart = getMondayStart(referenceDate);
      const weekEnd = addDays(weekStart, 6);
      scopedExpenses = state.transactions.filter(
        (tx) => tx.kind === 'expense' && tx.date >= weekStart && tx.date <= weekEnd,
      );
    } else {
      scopedExpenses = state.transactions.filter(
        (tx) => tx.kind === 'expense' && getMonthKey(tx.date) === currentMonthKey,
      );
    }

    const explicitSubject = extractSpendSubject(trimmed);
    const subjectCategory = explicitSubject
      ? detectCategoryQuery(explicitSubject)
      : detectCategoryQuery(trimmed);

    let matched: Transaction[];
    let subjectLabel: string;

    if (subjectCategory) {
      subjectLabel = CATEGORY_META[subjectCategory].shortLabel.toLowerCase();
      const lowerSub = explicitSubject?.toLowerCase();
      matched = scopedExpenses.filter(
        (tx) =>
          tx.category === subjectCategory ||
          (lowerSub ? tx.description.toLowerCase().includes(lowerSub) : false),
      );
    } else if (explicitSubject) {
      subjectLabel = explicitSubject;
      const needle = explicitSubject.toLowerCase();
      matched = scopedExpenses.filter(
        (tx) =>
          tx.description.toLowerCase().includes(needle) ||
          (tx.counterparty?.toLowerCase().includes(needle) ?? false),
      );
    } else {
      subjectLabel = '';
      matched = scopedExpenses;
    }

    const sorted = [...matched].sort((a, b) => b.date.localeCompare(a.date));
    const total = roundMoney(sorted.reduce((sum, tx) => sum + tx.amount, 0));

    const headline = subjectLabel
      ? `You spent ${formatMoney(total, currency)} on ${subjectLabel} ${timeframeLabel}.`
      : `You spent ${formatMoney(total, currency)} in total ${timeframeLabel}.`;
    const detail =
      sorted.length > 0
        ? `${sorted.length} matching expense(s) recorded ${timeframeLabel}.`
        : subjectLabel
          ? `No matching expenses recorded for ${subjectLabel} ${timeframeLabel}.`
          : `No expenses recorded ${timeframeLabel}.`;

    return {
      question: trimmed,
      intent: 'spend_category',
      headline,
      detail,
      metricLabel: subjectLabel
        ? `${subjectLabel.charAt(0).toUpperCase() + subjectLabel.slice(1)} (${timeframeLabel})`
        : `Total spent (${timeframeLabel})`,
      metricValue: formatMoney(total, currency),
      citations: sorted.slice(0, 10).map((tx) => toTxCitation(tx, walletNames)),
      suggestedFollowUps: [
        'Compare this week vs last week',
        'What are my biggest expenses this month?',
      ],
    };
  }

  // 8. Fallback
  return {
    question: trimmed,
    intent: 'fallback',
    headline: 'Ask about today, a spending category, a wallet balance, or open utang.',
    detail:
      'Ask Barya calculates answers directly from your saved local ledger with zero guesswork.',
    citations: [],
    suggestedFollowUps: [...SUGGESTED_QUESTIONS],
  };
}
