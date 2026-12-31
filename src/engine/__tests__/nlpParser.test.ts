import { describe, expect, it } from 'vitest';
import type { Wallet } from '@/types/ledger';
import {
  addDays,
  formatMoney,
  getCurrencySymbol,
  getDaysInMonth,
  getMonthKey,
  parseLocalDate,
  roundMoney,
  toLocalDateString,
} from '@/engine/money';
import { parseNaturalInput } from '@/engine/nlpParser';

const TEST_WALLETS: Wallet[] = [
  {
    id: 'w-cash',
    name: 'Cash',
    kind: 'cash',
    openingBalance: 2500,
    aliases: ['cash', 'pitaka'],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'w-gcash',
    name: 'GCash',
    kind: 'ewallet',
    openingBalance: 5000,
    aliases: ['gcash', 'g-cash'],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'w-bpi',
    name: 'BPI',
    kind: 'bank',
    openingBalance: 15000,
    aliases: ['bpi', 'bank'],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'w-maya',
    name: 'Maya',
    kind: 'ewallet',
    openingBalance: 3000,
    aliases: ['maya', 'paymaya'],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const REF_DATE = new Date(2026, 4, 15, 10, 30, 0); // 2026-05-15 local time

describe('money utilities', () => {
  it('rounds floating-point edge values accurately without negative zero', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(1.005)).toBe(1.01);
    expect(roundMoney(-1.005)).toBe(-1.01);
    expect(Object.is(roundMoney(-0.0001), -0)).toBe(false);
    expect(roundMoney(Number.NaN)).toBe(0);
  });

  it('formats PHP and USD amounts cleanly with signed and compact options', () => {
    expect(getCurrencySymbol('PHP')).toBe('₱');
    expect(getCurrencySymbol('USD')).toBe('$');
    expect(formatMoney(245, 'PHP')).toBe('₱245');
    expect(formatMoney(2450.5, 'PHP')).toBe('₱2,450.50');
    expect(formatMoney(3.99, 'USD')).toBe('$3.99');
    expect(formatMoney(-150, 'PHP')).toBe('-₱150');
    expect(formatMoney(500, 'PHP', { signed: true })).toBe('+₱500');
    expect(formatMoney(-500, 'PHP', { signed: true })).toBe('-₱500');
    expect(formatMoney(28000, 'PHP', { compact: true })).toBe('₱28k');
    expect(formatMoney(1500, 'PHP', { compact: true })).toBe('₱1.5k');
  });

  it('handles local calendar date utilities without UTC shift', () => {
    const lateNight = new Date(2026, 1, 28, 23, 55, 0); // Feb 28 23:55 local
    expect(toLocalDateString(lateNight)).toBe('2026-02-28');
    expect(getMonthKey(lateNight)).toBe('2026-02');
    expect(getMonthKey('2026-02-28')).toBe('2026-02');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-05-15', -1)).toBe('2026-05-14');
    expect(getDaysInMonth(2026, 1)).toBe(28);
    expect(getDaysInMonth(2024, 1)).toBe(29);
    const parsed = parseLocalDate('2026-05-15');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(4);
    expect(parsed.getDate()).toBe(15);
  });
});

describe('parseNaturalInput', () => {
  it('parses standard Taglish/English expense with brand and wallet', () => {
    const parsed = parseNaturalInput('Jollibee lunch 245 gcash', TEST_WALLETS, REF_DATE);
    expect(parsed.kind).toBe('expense');
    expect(parsed.amount).toBe(245);
    expect(parsed.category).toBe('food');
    expect(parsed.walletId).toBe('w-gcash');
    expect(parsed.matchedWalletByDefault).toBe(false);
    expect(parsed.date).toBe('2026-05-15');
    expect(parsed.confidence).toBe('high');
    expect(parsed.warnings).toHaveLength(0);
  });

  it('parses Taglish income with k shorthand and bank wallet', () => {
    const parsed = parseNaturalInput('sweldo 28k bpi', TEST_WALLETS, REF_DATE);
    expect(parsed.kind).toBe('income');
    expect(parsed.amount).toBe(28000);
    expect(parsed.category).toBe('salary');
    expect(parsed.walletId).toBe('w-bpi');
    expect(parsed.confidence).toBe('high');
  });

  it('parses utang lent (owed_to_me) and extracts counterparty', () => {
    const parsed = parseNaturalInput('utang ni Mark 500 dinner', TEST_WALLETS, REF_DATE);
    expect(parsed.kind).toBe('utang_lent');
    expect(parsed.utangDirection).toBe('owed_to_me');
    expect(parsed.counterparty).toBe('Mark');
    expect(parsed.amount).toBe(500);
    expect(parsed.category).toBe('utang');
  });

  it('parses utang borrowed (i_owe) with decimal k shorthand', () => {
    const parsed = parseNaturalInput('utang ko kay Carlo 1.2k grab', TEST_WALLETS, REF_DATE);
    expect(parsed.kind).toBe('utang_borrowed');
    expect(parsed.utangDirection).toBe('i_owe');
    expect(parsed.counterparty).toBe('Carlo');
    expect(parsed.amount).toBe(1200);
    expect(parsed.category).toBe('utang');
  });

  it('parses bill payment expense rather than mistaking paid for income', () => {
    const parsed = parseNaturalInput('paid Meralco 3450 maya', TEST_WALLETS, REF_DATE);
    expect(parsed.kind).toBe('expense');
    expect(parsed.category).toBe('bills');
    expect(parsed.amount).toBe(3450);
    expect(parsed.walletId).toBe('w-maya');
  });

  it('parses transfer between two distinct wallets in correct source/destination order', () => {
    const parsed = parseNaturalInput('transfer 2000 bpi to gcash', TEST_WALLETS, REF_DATE);
    expect(parsed.kind).toBe('transfer');
    expect(parsed.category).toBe('transfer');
    expect(parsed.amount).toBe(2000);
    expect(parsed.walletId).toBe('w-bpi');
    expect(parsed.toWalletId).toBe('w-gcash');
  });

  it('parses relative Taglish date kahapon and coffee category', () => {
    const parsed = parseNaturalInput('iced latte 165 kahapon cash', TEST_WALLETS, REF_DATE);
    expect(parsed.date).toBe('2026-05-14');
    expect(parsed.category).toBe('coffee');
    expect(parsed.amount).toBe(165);
    expect(parsed.walletId).toBe('w-cash');
  });

  it('parses explicit ISO date without treating date digits as amount', () => {
    const parsed = parseNaturalInput('2026-05-03 angkas 135 cash', TEST_WALLETS, REF_DATE);
    expect(parsed.date).toBe('2026-05-03');
    expect(parsed.amount).toBe(135);
    expect(parsed.category).toBe('transport');
    expect(parsed.walletId).toBe('w-cash');
  });

  it('handles currency prefixes, commas, and decimal amounts', () => {
    const phpParsed = parseNaturalInput('₱2,450.50 puregold groceries bpi', TEST_WALLETS, REF_DATE);
    expect(phpParsed.amount).toBe(2450.5);
    expect(phpParsed.category).toBe('groceries');
    expect(phpParsed.walletId).toBe('w-bpi');

    const usdParsed = parseNaturalInput('$12.50 spotify maya', TEST_WALLETS, REF_DATE);
    expect(usdParsed.amount).toBe(12.5);
    expect(usdParsed.category).toBe('bills');
    expect(usdParsed.walletId).toBe('w-maya');
  });

  it('Review Focus #1: extracts 45 from "3in1 coffee 45 gcash" ignoring alphanumeric product token', () => {
    const parsed = parseNaturalInput('3in1 coffee 45 gcash', TEST_WALLETS, REF_DATE);
    expect(parsed.amount).toBe(45);
    expect(parsed.category).toBe('coffee');
    expect(parsed.walletId).toBe('w-gcash');
    expect(parsed.description.toLowerCase()).toContain('3in1');

    const storeParsed = parseNaturalInput('7eleven snack 85 cash', TEST_WALLETS, REF_DATE);
    expect(storeParsed.amount).toBe(85);

    const store247 = parseNaturalInput('24/7 convenience 120 gcash', TEST_WALLETS, REF_DATE);
    expect(store247.amount).toBe(120);
  });

  it('Review Focus #1: rejects missing, zero, and negative amounts cleanly with plain warnings', () => {
    const missing = parseNaturalInput('Jollibee lunch', TEST_WALLETS, REF_DATE);
    expect(missing.amount).toBeNull();
    expect(missing.confidence).toBe('low');
    expect(missing.warnings.length).toBeGreaterThan(0);
    expect(missing.warnings.join(' ')).not.toMatch(/oops|—/i);

    const negative = parseNaturalInput('-500 test', TEST_WALLETS, REF_DATE);
    expect(negative.amount).toBeNull();
    expect(negative.confidence).toBe('low');
    expect(negative.warnings.length).toBeGreaterThan(0);
    expect(negative.warnings.join(' ')).not.toMatch(/oops|—/i);

    const zero = parseNaturalInput('0 coffee cash', TEST_WALLETS, REF_DATE);
    expect(zero.amount).toBeNull();
    expect(zero.confidence).toBe('low');
  });

  it('falls back to first active wallet with matchedWalletByDefault when wallet is omitted', () => {
    const parsed = parseNaturalInput('tapsilog 140', TEST_WALLETS, REF_DATE);
    expect(parsed.amount).toBe(140);
    expect(parsed.category).toBe('food');
    expect(parsed.walletId).toBe('w-cash');
    expect(parsed.matchedWalletByDefault).toBe(true);
    expect(parsed.confidence).toBe('medium');
  });
});
