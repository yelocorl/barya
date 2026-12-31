import { describe, expect, it } from 'vitest';
import { LEDGER_SCHEMA_VERSION, type LedgerState } from '@/types/ledger';
import { SUGGESTED_QUESTIONS, answerQuestion } from '@/engine/qaEngine';

const REF_DATE = new Date(2026, 4, 15, 13, 0, 0); // Friday, 2026-05-15

function makeQaState(): LedgerState {
  return {
    version: LEDGER_SCHEMA_VERSION,
    wallets: [
      {
        id: 'w-cash',
        name: 'Cash',
        kind: 'cash',
        openingBalance: 2000,
        aliases: ['cash'],
        createdAt: '2026-05-01T00:00:00.000Z',
      },
      {
        id: 'w-gcash',
        name: 'GCash',
        kind: 'ewallet',
        openingBalance: 6000,
        aliases: ['gcash'],
        createdAt: '2026-05-01T00:00:00.000Z',
      },
      {
        id: 'w-bpi',
        name: 'BPI',
        kind: 'bank',
        openingBalance: 15000,
        aliases: ['bpi'],
        createdAt: '2026-05-01T00:00:00.000Z',
      },
    ],
    transactions: [
      // Last week (Mon 2026-05-04 .. Sun 2026-05-10): total 150 + 3450 + 245 = 3845
      {
        id: 'tx-1',
        kind: 'expense',
        amount: 150,
        description: 'Iced latte',
        category: 'coffee',
        walletId: 'w-gcash',
        date: '2026-05-05',
        createdAt: '2026-05-05T08:00:00.000Z',
      },
      {
        id: 'tx-2',
        kind: 'expense',
        amount: 3450,
        description: 'Meralco electric bill',
        category: 'bills',
        walletId: 'w-bpi',
        date: '2026-05-07',
        createdAt: '2026-05-07T09:00:00.000Z',
      },
      {
        id: 'tx-3',
        kind: 'expense',
        amount: 245,
        description: 'Jollibee lunch',
        category: 'food',
        walletId: 'w-gcash',
        date: '2026-05-08',
        createdAt: '2026-05-08T12:00:00.000Z',
      },
      // This week (Mon 2026-05-11 .. Fri 2026-05-15): total 180 + 260 + 1200 = 1640
      {
        id: 'tx-4',
        kind: 'expense',
        amount: 180,
        description: 'Zus coffee',
        category: 'coffee',
        walletId: 'w-gcash',
        date: '2026-05-12',
        createdAt: '2026-05-12T08:30:00.000Z',
      },
      {
        id: 'tx-5',
        kind: 'expense',
        amount: 260,
        description: 'Jollibee chickenjoy',
        category: 'food',
        walletId: 'w-cash',
        date: '2026-05-14',
        createdAt: '2026-05-14T12:30:00.000Z',
      },
      {
        id: 'tx-6',
        kind: 'expense',
        amount: 1200,
        description: 'Puregold groceries',
        category: 'groceries',
        walletId: 'w-bpi',
        date: '2026-05-15',
        createdAt: '2026-05-15T10:00:00.000Z',
      },
    ],
    utangs: [
      {
        id: 'u-1',
        person: 'Mark',
        direction: 'owed_to_me',
        amount: 500,
        reason: 'Dinner split',
        date: '2026-05-10',
        status: 'open',
        createdAt: '2026-05-10T18:00:00.000Z',
      },
      {
        id: 'u-2',
        person: 'Ana',
        direction: 'owed_to_me',
        amount: 350,
        reason: 'Coffee run',
        date: '2026-05-12',
        status: 'open',
        createdAt: '2026-05-12T15:00:00.000Z',
      },
      {
        id: 'u-3',
        person: 'Carlo',
        direction: 'i_owe',
        amount: 420,
        reason: 'Grab share',
        date: '2026-05-13',
        status: 'open',
        createdAt: '2026-05-13T20:00:00.000Z',
      },
    ],
    bills: [],
    settings: {
      currency: 'PHP',
      monthlyBudget: 15000,
      paydayDays: [15, 30],
      expectedPaydayIncome: 18000,
      theme: 'light',
      isPro: false,
      privacyShieldDefault: true,
    },
    dataMode: 'sample',
  };
}

describe('answerQuestion (Ask Barya Q&A Engine)', () => {
  it('exports suggested questions without em dashes', () => {
    expect(SUGGESTED_QUESTIONS.length).toBeGreaterThanOrEqual(4);
    for (const q of SUGGESTED_QUESTIONS) {
      expect(q).not.toContain('—');
    }
  });

  it('answers category spend questions with exact sum and citations', () => {
    const ans = answerQuestion('How much did I spend on coffee this month?', makeQaState(), REF_DATE);
    expect(ans.intent).toBe('spend_category');
    expect(ans.headline).toContain('₱330');
    expect(ans.citations).toHaveLength(2);
    expect(ans.citations.map((c) => c.id)).toEqual(expect.arrayContaining(['tx-1', 'tx-4']));
  });

  it('answers merchant-specific Taglish spend questions by matching description substring', () => {
    const ans = answerQuestion('Magkano gastos ko sa Jollibee?', makeQaState(), REF_DATE);
    expect(ans.intent).toBe('spend_category');
    expect(ans.headline).toContain('₱505');
    expect(ans.citations).toHaveLength(2);
    expect(ans.citations.map((c) => c.id)).toEqual(expect.arrayContaining(['tx-3', 'tx-5']));
  });

  it('answers affordability questions against remaining budget and liquid balance', () => {
    const yesAns = answerQuestion('Can I afford a 3500 purchase?', makeQaState(), REF_DATE);
    expect(yesAns.intent).toBe('affordability');
    expect(yesAns.headline.toLowerCase()).toContain('yes');
    expect(yesAns.headline).toContain('₱3,500');

    const overAns = answerQuestion('Kaya ba ng budget ang 25000?', makeQaState(), REF_DATE);
    expect(overAns.intent).toBe('affordability');
    expect(overAns.headline.toLowerCase()).not.toContain('yes');
  });

  it('answers utang summary questions with exact open citations', () => {
    const ans = answerQuestion('Who still owes me money?', makeQaState(), REF_DATE);
    expect(ans.intent).toBe('utang_summary');
    expect(ans.headline).toContain('₱850');
    expect(ans.citations).toHaveLength(2);
    expect(ans.citations.map((c) => c.label)).toEqual(expect.arrayContaining(['Mark', 'Ana']));
  });

  it('answers Monday-anchored week-over-week comparisons with exact totals and delta', () => {
    const ans = answerQuestion('Compare this week vs last week', makeQaState(), REF_DATE);
    expect(ans.intent).toBe('week_comparison');
    // This week: 1640, Last week: 3845, Delta: -2205 (less)
    expect(ans.headline).toContain('₱2,205');
    expect(ans.headline.toLowerCase()).toContain('less');
    expect(ans.detail).toContain('₱1,640');
    expect(ans.detail).toContain('₱3,845');
  });

  it('answers specific wallet balance questions accurately', () => {
    const ans = answerQuestion('How much is left in GCash?', makeQaState(), REF_DATE);
    expect(ans.intent).toBe('wallet_balances');
    // GCash: 6000 - 150 - 245 - 180 = 5425
    expect(ans.headline).toContain('GCash');
    expect(ans.headline).toContain('₱5,425');
  });

  it('answers top expenses sorted descending for the current month', () => {
    const ans = answerQuestion('What are my biggest expenses this month?', makeQaState(), REF_DATE);
    expect(ans.intent).toBe('top_expenses');
    expect(ans.citations).toHaveLength(5);
    expect(ans.citations[0].id).toBe('tx-2');
    expect(ans.citations[0].amount).toBe(3450);
    expect(ans.citations[1].id).toBe('tx-6');
    expect(ans.citations[1].amount).toBe(1200);
  });

  it('answers safe to spend today questions accurately', () => {
    const ans = answerQuestion('How much can I spend today?', makeQaState(), REF_DATE);
    expect(ans.intent).toBe('safe_today');
    expect(ans.metricLabel).toBe('Safe to spend today');
    expect(ans.headline).not.toContain('—');
  });

  it('returns helpful fallback for unrecognized queries with zero Oops or em dashes', () => {
    const ans = answerQuestion('xyz random gibberish', makeQaState(), REF_DATE);
    expect(ans.intent).toBe('fallback');
    expect(ans.suggestedFollowUps.length).toBeGreaterThanOrEqual(4);
    expect(`${ans.headline} ${ans.detail}`).not.toMatch(/oops|—/i);
  });
});
