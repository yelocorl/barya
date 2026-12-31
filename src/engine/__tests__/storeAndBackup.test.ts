import { afterEach, describe, expect, it } from 'vitest';
import {
  FREE_WALLET_LIMIT,
  LEDGER_SCHEMA_VERSION,
  type LedgerState,
} from '@/types/ledger';
import {
  exportLedgerToJson,
  exportTransactionsToCsv,
  parseImportedLedgerJson,
} from '@/engine/backup';
import { createFreshLedger, createSampleLedger } from '@/data/sampleLedger';
import {
  STORAGE_KEY,
  applyAddFromParsed,
  applyAddTransaction,
  applyAddWallet,
  applyArchiveWallet,
  applyDeleteUtang,
  applyMarkBillPaid,
  applySettleUtang,
  loadInitialState,
  persistLedgerState,
} from '@/store/useLedgerStore';
import {
  calculateSafeToSpend,
  calculateWalletBalances,
  deriveVibeSummary,
} from '@/engine/calculations';
import { answerQuestion } from '@/engine/qaEngine';
import { parseNaturalInput } from '@/engine/nlpParser';

const REF_DATE = new Date(2026, 4, 15, 11, 0, 0); // 2026-05-15

function installMockLocalStorage(initial?: Record<string, string>) {
  const store = new Map<string, string>(Object.entries(initial ?? {}));
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return mockStorage;
}

afterEach(() => {
  if ('localStorage' in globalThis) {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

describe('sampleLedger and freshLedger', () => {
  it('createSampleLedger seeds 3 starter wallets, realistic PH transactions, 3 utangs, and 4 recurring bills', () => {
    const sample = createSampleLedger(REF_DATE);
    expect(sample.version).toBe(LEDGER_SCHEMA_VERSION);
    expect(sample.dataMode).toBe('sample');
    expect(sample.wallets).toHaveLength(FREE_WALLET_LIMIT);
    expect(sample.wallets.map((w) => w.name)).toEqual(['Cash', 'GCash', 'BPI']);
    expect(sample.transactions.length).toBeGreaterThanOrEqual(8);
    expect(sample.utangs).toHaveLength(3);
    expect(sample.utangs.map((u) => u.person)).toEqual(
      expect.arrayContaining(['Mark', 'Ana', 'Carlo']),
    );
    expect(sample.bills).toHaveLength(4);
    expect(sample.bills.map((b) => b.name)).toEqual(
      expect.arrayContaining(['Meralco', 'PLDT Fiber', 'Rent', 'Spotify']),
    );
    expect(JSON.stringify(sample)).not.toContain('—');
  });

  it('createFreshLedger starts with 3 zero-balance wallets and empty ledger collections', () => {
    const fresh = createFreshLedger(REF_DATE, 'PHP');
    expect(fresh.dataMode).toBe('fresh');
    expect(fresh.wallets).toHaveLength(3);
    expect(fresh.wallets.every((w) => w.openingBalance === 0)).toBe(true);
    expect(fresh.transactions).toHaveLength(0);
    expect(fresh.utangs).toHaveLength(0);
    expect(fresh.bills).toHaveLength(0);
  });

  it('Day-1 regression (2027-01-01): does not collapse prior transactions onto Jan 1 and keeps Safe-to-Spend healthy with real week comparison', () => {
    const jan1 = new Date(2027, 0, 1, 10, 0, 0);
    const sample = createSampleLedger(jan1);

    const todayExpenses = sample.transactions.filter(
      (tx) => tx.kind === 'expense' && tx.date === '2027-01-01',
    );
    expect(todayExpenses).toHaveLength(1);
    expect(todayExpenses[0].category).toBe('coffee');
    expect(todayExpenses[0].amount).toBe(145);

    const priorMonthTxs = sample.transactions.filter((tx) => tx.date < '2027-01-01');
    expect(priorMonthTxs.length).toBeGreaterThanOrEqual(8);

    // Days 1..6 of the month all stay genuinely healthy on first run
    for (let day = 1; day <= 6; day += 1) {
      const ref = new Date(2027, 0, day, 10, 0, 0);
      const daySample = createSampleLedger(ref);
      const breakdown = calculateSafeToSpend(daySample, ref);
      const vibe = deriveVibeSummary(daySample, ref);
      expect(breakdown.safeToSpendToday).toBeGreaterThan(0);
      expect(breakdown.status).toBe('healthy');
      expect(vibe.healthGrade).not.toBe('Reset');
    }

    const weekAnswer = answerQuestion('Compare this week vs last week', sample, jan1);
    expect(weekAnswer.intent).toBe('week_comparison');
    expect(weekAnswer.citations.length).toBeGreaterThan(0);
    expect(weekAnswer.detail).not.toContain('across 0 expense(s)');
  });
});

describe('CSV and JSON backup', () => {
  it('exports CSV with header and proper comma/quote escaping', () => {
    const state = createFreshLedger(REF_DATE);
    const added = applyAddTransaction(state, {
      kind: 'expense',
      amount: 245.5,
      description: 'Jollibee "Super" Meal, Makati',
      category: 'food',
      walletId: 'w-gcash',
      date: '2026-05-15',
    });
    expect(added.result.ok).toBe(true);

    const csv = exportTransactionsToCsv(added.nextState);
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Date,Kind,Description,Category,Amount');
    expect(lines[1]).toContain('"Jollibee ""Super"" Meal, Makati"');
    expect(lines[1]).toContain('245.5');
    expect(lines[1]).toContain('GCash');
  });

  it('round-trips JSON export and import accurately', () => {
    const sample = createSampleLedger(REF_DATE);
    const raw = exportLedgerToJson(sample);
    const parsed = parseImportedLedgerJson(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.wallets).toHaveLength(sample.wallets.length);
      expect(parsed.state.transactions).toHaveLength(sample.transactions.length);
      expect(parsed.state.utangs).toHaveLength(sample.utangs.length);
      expect(parsed.state.bills).toHaveLength(sample.bills.length);
    }
  });

  it('Review Focus #4: rejects corrupted JSON, wrong schema version, missing arrays, and negative amounts cleanly without Oops', () => {
    const badJson = parseImportedLedgerJson('{ not valid json');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) {
      expect(badJson.error).not.toMatch(/oops|—/i);
    }

    const wrongVersion = parseImportedLedgerJson(
      JSON.stringify({ ...createFreshLedger(REF_DATE), version: 99 }),
    );
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) {
      expect(wrongVersion.error).not.toMatch(/oops|—/i);
    }

    const missingArrays = parseImportedLedgerJson(
      JSON.stringify({ version: 1, wallets: [] }),
    );
    expect(missingArrays.ok).toBe(false);

    const sample = createSampleLedger(REF_DATE);
    const negativeAmountPayload: LedgerState = {
      ...sample,
      transactions: [
        {
          ...sample.transactions[0],
          amount: -250,
        },
      ],
    };
    const negRes = parseImportedLedgerJson(JSON.stringify(negativeAmountPayload));
    expect(negRes.ok).toBe(false);
    if (!negRes.ok) {
      expect(negRes.error).not.toMatch(/oops|—/i);
    }
  });

  it('Review Focus #4: loadInitialState recovers gracefully when localStorage holds corrupted JSON', () => {
    installMockLocalStorage({ [STORAGE_KEY]: '{broken-json:::' });
    const recovered = loadInitialState(REF_DATE);
    expect(recovered.version).toBe(LEDGER_SCHEMA_VERSION);
    expect(recovered.wallets).toHaveLength(3);

    // Also verifies persist + clean reload round-trip
    const fresh = createFreshLedger(REF_DATE, 'USD');
    persistLedgerState(fresh);
    const reloaded = loadInitialState(REF_DATE);
    expect(reloaded.settings.currency).toBe('USD');
    expect(reloaded.dataMode).toBe('fresh');
  });
});

describe('store state transitions', () => {
  it('Review Focus #1: refuses transactions with amount <= 0 or NaN without mutating state', () => {
    const fresh = createFreshLedger(REF_DATE);
    const zeroRes = applyAddTransaction(fresh, {
      kind: 'expense',
      amount: 0,
      description: 'Zero',
      category: 'food',
      walletId: 'w-cash',
      date: '2026-05-15',
    });
    expect(zeroRes.result.ok).toBe(false);
    expect(zeroRes.nextState).toBe(fresh);

    const negRes = applyAddTransaction(fresh, {
      kind: 'expense',
      amount: -100,
      description: 'Negative',
      category: 'food',
      walletId: 'w-cash',
      date: '2026-05-15',
    });
    expect(negRes.result.ok).toBe(false);
    expect(negRes.nextState).toBe(fresh);

    const nanRes = applyAddTransaction(fresh, {
      kind: 'expense',
      amount: Number.NaN,
      description: 'NaN',
      category: 'food',
      walletId: 'w-cash',
      date: '2026-05-15',
    });
    expect(nanRes.result.ok).toBe(false);
    expect(nanRes.nextState).toBe(fresh);

    const missingParsed = parseNaturalInput('Jollibee lunch', fresh.wallets, REF_DATE);
    const parsedRes = applyAddFromParsed(fresh, missingParsed);
    expect(parsedRes.result.ok).toBe(false);
    expect(parsedRes.nextState).toBe(fresh);
  });

  it('Review Focus #5: enforces Free 3-wallet cap with requiresPro, succeeding after Pro unlock or archiving', () => {
    const freeState = createFreshLedger(REF_DATE);
    expect(freeState.wallets).toHaveLength(3);
    expect(freeState.settings.isPro).toBe(false);

    const blocked = applyAddWallet(freeState, {
      name: 'Maya',
      kind: 'ewallet',
      openingBalance: 1000,
    });
    expect(blocked.result.ok).toBe(false);
    expect(blocked.result.requiresPro).toBe(true);
    expect(blocked.nextState.wallets).toHaveLength(3);

    // Succeeds when Pro is unlocked
    const proState: LedgerState = {
      ...freeState,
      settings: { ...freeState.settings, isPro: true },
    };
    const proAdded = applyAddWallet(proState, {
      name: 'Maya',
      kind: 'ewallet',
      openingBalance: 1000,
    });
    expect(proAdded.result.ok).toBe(true);
    expect(proAdded.nextState.wallets).toHaveLength(4);

    // Also succeeds on Free tier after archiving an active wallet
    const archived = applyArchiveWallet(freeState, 'w-bpi');
    expect(archived.result.ok).toBe(true);
    const freeAfterArchive = applyAddWallet(archived.nextState, {
      name: 'Maya',
      kind: 'ewallet',
      openingBalance: 1000,
    });
    expect(freeAfterArchive.result.ok).toBe(true);
    expect(freeAfterArchive.nextState.wallets.filter((w) => !w.archived)).toHaveLength(3);
  });

  it('Review Focus #3: applySettleUtang is idempotent and preserves wallet balance sign even after utang deletion', () => {
    const sample = createSampleLedger(REF_DATE);
    const openMark = sample.utangs.find((u) => u.person === 'Mark' && u.status === 'open');
    expect(openMark).toBeDefined();
    if (!openMark) return;

    const beforeBalances = new Map(
      calculateWalletBalances(sample, REF_DATE).map((s) => [s.wallet.id, s.balance]),
    );
    const gcashBefore = beforeBalances.get('w-gcash') ?? 0;

    // First settlement succeeds atomically
    const first = applySettleUtang(sample, openMark.id, 'w-gcash', '2026-05-15');
    expect(first.result.ok).toBe(true);
    expect(first.result.data?.kind).toBe('utang_settlement');
    expect(first.result.data?.settlementDirection).toBe('owed_to_me');

    const settledRecord = first.nextState.utangs.find((u) => u.id === openMark.id);
    expect(settledRecord?.status).toBe('settled');

    const afterFirstBalances = new Map(
      calculateWalletBalances(first.nextState, REF_DATE).map((s) => [s.wallet.id, s.balance]),
    );
    expect(afterFirstBalances.get('w-gcash')).toBe(gcashBefore + openMark.amount);

    // Second settlement attempt on same record fails idempotently with zero duplicate movement
    const second = applySettleUtang(first.nextState, openMark.id, 'w-gcash', '2026-05-15');
    expect(second.result.ok).toBe(false);
    expect(second.nextState.transactions).toHaveLength(first.nextState.transactions.length);

    // Deleting the utang record later MUST preserve GCash balance via tx.settlementDirection
    const deleted = applyDeleteUtang(first.nextState, openMark.id);
    expect(deleted.result.ok).toBe(true);
    const afterDeleteBalances = new Map(
      calculateWalletBalances(deleted.nextState, REF_DATE).map((s) => [s.wallet.id, s.balance]),
    );
    expect(afterDeleteBalances.get('w-gcash')).toBe(gcashBefore + openMark.amount);
  });

  it('applyMarkBillPaid atomically logs expense and stamps lastPaidMonth and lastPaidDate', () => {
    const sample = createSampleLedger(REF_DATE);
    const unpaidPldt = sample.bills.find((b) => b.name === 'PLDT Fiber');
    expect(unpaidPldt).toBeDefined();
    if (!unpaidPldt) return;

    const paid = applyMarkBillPaid(sample, unpaidPldt.id, 'w-bpi', '2026-05-15');
    expect(paid.result.ok).toBe(true);
    expect(paid.result.data?.kind).toBe('expense');
    expect(paid.result.data?.billId).toBe(unpaidPldt.id);
    expect(paid.result.data?.amount).toBe(unpaidPldt.amount);

    const updatedBill = paid.nextState.bills.find((b) => b.id === unpaidPldt.id);
    expect(updatedBill?.lastPaidMonth).toBe('2026-05');
    expect(updatedBill?.lastPaidDate).toBe('2026-05-15');

    // Second payment in same month is blocked cleanly
    const duplicate = applyMarkBillPaid(paid.nextState, unpaidPldt.id, 'w-bpi', '2026-05-15');
    expect(duplicate.result.ok).toBe(false);
    expect(duplicate.nextState.transactions).toHaveLength(paid.nextState.transactions.length);
  });
});
