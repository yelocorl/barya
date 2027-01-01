import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FREE_WALLET_LIMIT,
  type ActionResult,
  type AppSettings,
  type LedgerState,
  type LedgerStoreValue,
  type NewBillInput,
  type NewTransactionInput,
  type NewUtangInput,
  type NewWalletInput,
  type ParsedEntry,
  type RecurringBill,
  type Transaction,
  type UndoSnapshot,
  type UtangRecord,
  type Wallet,
} from '@/types/ledger';
import { parseImportedLedgerJson } from '@/engine/backup';
import { getMonthKey, roundMoney, toLocalDateString } from '@/engine/money';
import {
  isValidMoneyAmount,
  isValidOpeningBalance,
  MAX_ALIASES_PER_WALLET,
  MAX_MONEY_AMOUNT,
  MAX_RAW_INPUT_LENGTH,
  MAX_SHORT_TEXT_LENGTH,
  sanitizeBoundedText,
} from '@/engine/security';
import { createFreshLedger, createSampleLedger } from '@/data/sampleLedger';

export const STORAGE_KEY = 'barya.ledger.v1';

let idCounter = 0;

function createId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}-${Math.random().toString(36).slice(2, 7)}`;
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadInitialState(referenceDate: Date = new Date()): LedgerState {
  const storage = getSafeStorage();
  if (!storage) {
    return createSampleLedger(referenceDate);
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSampleLedger(referenceDate);
    }
    const parsed = parseImportedLedgerJson(raw);
    if (parsed.ok) {
      return parsed.state;
    }
    return createSampleLedger(referenceDate);
  } catch {
    return createSampleLedger(referenceDate);
  }
}

export function persistLedgerState(state: LedgerState): void {
  const storage = getSafeStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or private-mode write failures safely
  }
}

export function applyAddTransaction(
  state: LedgerState,
  input: NewTransactionInput,
): { nextState: LedgerState; result: ActionResult<Transaction> } {
  if (!isValidMoneyAmount(roundMoney(input.amount))) {
    return {
      nextState: state,
      result: {
        ok: false,
        error: 'Amount must be greater than zero and within supported limits.',
      },
    };
  }

  const walletExists = state.wallets.some((w) => w.id === input.walletId);
  if (!walletExists) {
    return {
      nextState: state,
      result: { ok: false, error: 'Choose an existing wallet for this entry.' },
    };
  }

  if (input.kind === 'transfer') {
    if (!input.toWalletId || !state.wallets.some((w) => w.id === input.toWalletId)) {
      return {
        nextState: state,
        result: { ok: false, error: 'Choose a destination wallet for this transfer.' },
      };
    }
    if (input.toWalletId === input.walletId) {
      return {
        nextState: state,
        result: {
          ok: false,
          error: 'Source and destination wallets must be different.',
        },
      };
    }
  }

  const tx: Transaction = {
    id: createId('tx'),
    kind: input.kind,
    amount: roundMoney(input.amount),
    description: sanitizeBoundedText(input.description, MAX_SHORT_TEXT_LENGTH) || 'Entry',
    category: input.category,
    walletId: input.walletId,
    toWalletId: input.kind === 'transfer' ? input.toWalletId : undefined,
    counterparty: input.counterparty
      ? sanitizeBoundedText(input.counterparty, MAX_SHORT_TEXT_LENGTH) || undefined
      : undefined,
    date: input.date || toLocalDateString(new Date()),
    createdAt: new Date().toISOString(),
    rawInput: input.rawInput
      ? sanitizeBoundedText(input.rawInput, MAX_RAW_INPUT_LENGTH) || undefined
      : undefined,
  };

  return {
    nextState: {
      ...state,
      transactions: [tx, ...state.transactions],
    },
    result: { ok: true, data: tx },
  };
}

export function applyAddUtang(
  state: LedgerState,
  input: NewUtangInput,
): { nextState: LedgerState; result: ActionResult<UtangRecord> } {
  const person = sanitizeBoundedText(input.person, MAX_SHORT_TEXT_LENGTH);
  if (!person) {
    return {
      nextState: state,
      result: { ok: false, error: 'Enter the person name for this utang record.' },
    };
  }
  if (!isValidMoneyAmount(roundMoney(input.amount))) {
    return {
      nextState: state,
      result: {
        ok: false,
        error: 'Amount must be greater than zero and within supported limits.',
      },
    };
  }

  const amount = roundMoney(input.amount);
  const date = input.date || toLocalDateString(new Date());
  const nowIso = new Date().toISOString();

  const utang: UtangRecord = {
    id: createId('utang'),
    person,
    direction: input.direction,
    amount,
    reason: sanitizeBoundedText(input.reason, MAX_SHORT_TEXT_LENGTH) || 'Shared split',
    date,
    dueDate: input.dueDate?.trim() || undefined,
    status: 'open',
    originWalletId: input.originWalletId,
    createdAt: nowIso,
  };

  let nextTransactions = state.transactions;
  if (
    input.recordWalletMovement &&
    input.originWalletId &&
    state.wallets.some((w) => w.id === input.originWalletId)
  ) {
    const movementTx: Transaction = {
      id: createId('tx'),
      kind: input.direction === 'owed_to_me' ? 'utang_lent' : 'utang_borrowed',
      amount,
      description: utang.reason,
      category: 'utang',
      walletId: input.originWalletId,
      counterparty: person,
      utangId: utang.id,
      date,
      createdAt: nowIso,
    };
    nextTransactions = [movementTx, ...state.transactions];
  }

  return {
    nextState: {
      ...state,
      utangs: [utang, ...state.utangs],
      transactions: nextTransactions,
    },
    result: { ok: true, data: utang },
  };
}

export function applyAddFromParsed(
  state: LedgerState,
  entry: ParsedEntry,
): { nextState: LedgerState; result: ActionResult<Transaction | UtangRecord> } {
  if (
    entry.amount === null ||
    !Number.isFinite(entry.amount) ||
    roundMoney(entry.amount) <= 0
  ) {
    return {
      nextState: state,
      result: {
        ok: false,
        error: 'Add an amount greater than zero before saving this entry.',
      },
    };
  }

  if (entry.kind === 'utang_lent' || entry.kind === 'utang_borrowed') {
    return applyAddUtang(state, {
      person: entry.counterparty?.trim() || 'Someone',
      direction:
        entry.utangDirection ??
        (entry.kind === 'utang_lent' ? 'owed_to_me' : 'i_owe'),
      amount: entry.amount,
      reason: entry.description.trim() || 'Shared split',
      date: entry.date,
      originWalletId: entry.walletId,
      recordWalletMovement: true,
    });
  }

  return applyAddTransaction(state, {
    kind: entry.kind,
    amount: entry.amount,
    description: entry.description,
    category: entry.category,
    walletId: entry.walletId,
    toWalletId: entry.toWalletId,
    counterparty: entry.counterparty,
    date: entry.date,
    rawInput: entry.rawInput,
  });
}

export function applyUpdateTransaction(
  state: LedgerState,
  id: string,
  patch: Partial<NewTransactionInput>,
): { nextState: LedgerState; result: ActionResult<Transaction> } {
  const existing = state.transactions.find((tx) => tx.id === id);
  if (!existing) {
    return {
      nextState: state,
      result: { ok: false, error: 'Transaction not found.' },
    };
  }

  if (patch.amount !== undefined) {
    if (!isValidMoneyAmount(roundMoney(patch.amount))) {
      return {
        nextState: state,
        result: {
          ok: false,
          error: 'Amount must be greater than zero and within supported limits.',
        },
      };
    }
  }

  const nextKind = patch.kind ?? existing.kind;
  const nextWalletId = patch.walletId ?? existing.walletId;
  const nextToWalletId =
    patch.toWalletId !== undefined ? patch.toWalletId : existing.toWalletId;

  if (!state.wallets.some((w) => w.id === nextWalletId)) {
    return {
      nextState: state,
      result: { ok: false, error: 'Selected wallet does not exist.' },
    };
  }

  if (nextKind === 'transfer') {
    if (!nextToWalletId || !state.wallets.some((w) => w.id === nextToWalletId)) {
      return {
        nextState: state,
        result: { ok: false, error: 'Choose a valid destination wallet.' },
      };
    }
    if (nextToWalletId === nextWalletId) {
      return {
        nextState: state,
        result: {
          ok: false,
          error: 'Source and destination wallets must be different.',
        },
      };
    }
  }

  const updated: Transaction = {
    ...existing,
    kind: nextKind,
    amount: patch.amount !== undefined ? roundMoney(patch.amount) : existing.amount,
    description:
      patch.description !== undefined
        ? sanitizeBoundedText(patch.description, MAX_SHORT_TEXT_LENGTH) || existing.description
        : existing.description,
    category: patch.category ?? existing.category,
    walletId: nextWalletId,
    toWalletId: nextKind === 'transfer' ? nextToWalletId : undefined,
    counterparty:
      patch.counterparty !== undefined
        ? sanitizeBoundedText(patch.counterparty, MAX_SHORT_TEXT_LENGTH) || undefined
        : existing.counterparty,
    date: patch.date ?? existing.date,
  };

  return {
    nextState: {
      ...state,
      transactions: state.transactions.map((tx) => (tx.id === id ? updated : tx)),
    },
    result: { ok: true, data: updated },
  };
}

export function applyDeleteTransaction(
  state: LedgerState,
  id: string,
): { nextState: LedgerState; result: ActionResult } {
  const exists = state.transactions.some((tx) => tx.id === id);
  if (!exists) {
    return {
      nextState: state,
      result: { ok: false, error: 'Transaction not found.' },
    };
  }
  return {
    nextState: {
      ...state,
      transactions: state.transactions.filter((tx) => tx.id !== id),
    },
    result: { ok: true },
  };
}

export function applyAddWallet(
  state: LedgerState,
  input: NewWalletInput,
): { nextState: LedgerState; result: ActionResult<Wallet> } {
  const activeCount = state.wallets.filter((w) => !w.archived).length;
  if (!state.settings.isPro && activeCount >= FREE_WALLET_LIMIT) {
    return {
      nextState: state,
      result: {
        ok: false,
        requiresPro: true,
        error: `Free accounts support up to ${FREE_WALLET_LIMIT} active wallets. Unlock Barya Pro for unlimited wallets.`,
      },
    };
  }

  const trimmedName = sanitizeBoundedText(input.name, MAX_SHORT_TEXT_LENGTH);
  if (!trimmedName) {
    return {
      nextState: state,
      result: { ok: false, error: 'Enter a wallet name.' },
    };
  }

  if (!isValidOpeningBalance(input.openingBalance)) {
    return {
      nextState: state,
      result: { ok: false, error: 'Enter a valid opening balance within supported limits.' },
    };
  }

  const aliasSet = new Set<string>([trimmedName.toLowerCase()]);
  for (const alias of (input.aliases ?? []).slice(0, MAX_ALIASES_PER_WALLET)) {
    const clean = sanitizeBoundedText(alias, 60).toLowerCase();
    if (clean) aliasSet.add(clean);
  }

  const wallet: Wallet = {
    id: createId('w'),
    name: trimmedName,
    kind: input.kind,
    openingBalance: roundMoney(input.openingBalance),
    aliases: Array.from(aliasSet),
    createdAt: new Date().toISOString(),
  };

  return {
    nextState: {
      ...state,
      wallets: [...state.wallets, wallet],
    },
    result: { ok: true, data: wallet },
  };
}

export function applyArchiveWallet(
  state: LedgerState,
  id: string,
): { nextState: LedgerState; result: ActionResult } {
  const target = state.wallets.find((w) => w.id === id);
  if (!target || target.archived) {
    return {
      nextState: state,
      result: { ok: false, error: 'Active wallet not found.' },
    };
  }

  const activeCount = state.wallets.filter((w) => !w.archived).length;
  if (activeCount <= 1) {
    return {
      nextState: state,
      result: {
        ok: false,
        error: 'Keep at least one active wallet in your ledger.',
      },
    };
  }

  return {
    nextState: {
      ...state,
      wallets: state.wallets.map((w) => (w.id === id ? { ...w, archived: true } : w)),
    },
    result: { ok: true },
  };
}

export function applyTransferBetweenWallets(
  state: LedgerState,
  fromWalletId: string,
  toWalletId: string,
  amount: number,
  note?: string,
  date: string = toLocalDateString(new Date()),
): { nextState: LedgerState; result: ActionResult<Transaction> } {
  const fromWallet = state.wallets.find((w) => w.id === fromWalletId);
  const toWallet = state.wallets.find((w) => w.id === toWalletId);
  if (!fromWallet || !toWallet) {
    return {
      nextState: state,
      result: { ok: false, error: 'Select both source and destination wallets.' },
    };
  }

  const description =
    note?.trim() || `Transfer ${fromWallet.name} to ${toWallet.name}`;

  return applyAddTransaction(state, {
    kind: 'transfer',
    amount,
    description,
    category: 'transfer',
    walletId: fromWalletId,
    toWalletId,
    date,
  });
}

export function applySettleUtang(
  state: LedgerState,
  utangId: string,
  walletId: string,
  date: string = toLocalDateString(new Date()),
): { nextState: LedgerState; result: ActionResult<Transaction> } {
  const utang = state.utangs.find((u) => u.id === utangId);
  if (!utang) {
    return {
      nextState: state,
      result: { ok: false, error: 'Utang record not found.' },
    };
  }
  if (utang.status === 'settled') {
    return {
      nextState: state,
      result: { ok: false, error: 'This utang record is already settled.' },
    };
  }
  if (!state.wallets.some((w) => w.id === walletId)) {
    return {
      nextState: state,
      result: { ok: false, error: 'Choose a valid wallet for this settlement.' },
    };
  }

  const nowIso = new Date().toISOString();
  const settlementTx: Transaction = {
    id: createId('tx'),
    kind: 'utang_settlement',
    amount: roundMoney(utang.amount),
    description:
      utang.direction === 'owed_to_me'
        ? `${utang.person} settled ${utang.reason}`
        : `Paid ${utang.person} for ${utang.reason}`,
    category: 'utang',
    walletId,
    counterparty: utang.person,
    utangId: utang.id,
    settlementDirection: utang.direction,
    date,
    createdAt: nowIso,
  };

  const nextUtangs = state.utangs.map((u) =>
    u.id === utangId
      ? {
          ...u,
          status: 'settled' as const,
          settledAt: date,
          settledWalletId: walletId,
          settlementTransactionId: settlementTx.id,
        }
      : u,
  );

  return {
    nextState: {
      ...state,
      utangs: nextUtangs,
      transactions: [settlementTx, ...state.transactions],
    },
    result: { ok: true, data: settlementTx },
  };
}

export function applyDeleteUtang(
  state: LedgerState,
  utangId: string,
): { nextState: LedgerState; result: ActionResult } {
  const exists = state.utangs.some((u) => u.id === utangId);
  if (!exists) {
    return {
      nextState: state,
      result: { ok: false, error: 'Utang record not found.' },
    };
  }
  return {
    nextState: {
      ...state,
      utangs: state.utangs.filter((u) => u.id !== utangId),
    },
    result: { ok: true },
  };
}

export function applyAddBill(
  state: LedgerState,
  input: NewBillInput,
): { nextState: LedgerState; result: ActionResult<RecurringBill> } {
  const name = sanitizeBoundedText(input.name, MAX_SHORT_TEXT_LENGTH);
  if (!name) {
    return {
      nextState: state,
      result: { ok: false, error: 'Enter a bill name.' },
    };
  }
  if (!isValidMoneyAmount(roundMoney(input.amount))) {
    return {
      nextState: state,
      result: {
        ok: false,
        error: 'Bill amount must be greater than zero and within supported limits.',
      },
    };
  }
  if (!state.wallets.some((w) => w.id === input.walletId)) {
    return {
      nextState: state,
      result: { ok: false, error: 'Choose an existing wallet for this bill.' },
    };
  }

  const dueDay = Math.min(31, Math.max(1, Math.round(input.dueDay)));
  const bill: RecurringBill = {
    id: createId('bill'),
    name,
    amount: roundMoney(input.amount),
    category: input.category,
    walletId: input.walletId,
    dueDay,
    frequency: input.frequency,
    active: true,
  };

  return {
    nextState: {
      ...state,
      bills: [...state.bills, bill],
    },
    result: { ok: true, data: bill },
  };
}

export function applyMarkBillPaid(
  state: LedgerState,
  billId: string,
  walletId?: string,
  date: string = toLocalDateString(new Date()),
): { nextState: LedgerState; result: ActionResult<Transaction> } {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) {
    return {
      nextState: state,
      result: { ok: false, error: 'Recurring bill not found.' },
    };
  }

  const targetWalletId = walletId ?? bill.walletId;
  if (!state.wallets.some((w) => w.id === targetWalletId)) {
    return {
      nextState: state,
      result: { ok: false, error: 'Choose a valid wallet to pay this bill.' },
    };
  }

  const paidMonth = getMonthKey(date);
  if (bill.frequency === 'monthly' && bill.lastPaidMonth === paidMonth) {
    return {
      nextState: state,
      result: { ok: false, error: 'This bill is already marked paid for this month.' },
    };
  }

  const expenseTx: Transaction = {
    id: createId('tx'),
    kind: 'expense',
    amount: roundMoney(bill.amount),
    description: bill.name,
    category: bill.category,
    walletId: targetWalletId,
    billId: bill.id,
    date,
    createdAt: new Date().toISOString(),
  };

  const nextBills = state.bills.map((b) =>
    b.id === billId
      ? {
          ...b,
          lastPaidMonth: paidMonth,
          lastPaidDate: date,
        }
      : b,
  );

  return {
    nextState: {
      ...state,
      bills: nextBills,
      transactions: [expenseTx, ...state.transactions],
    },
    result: { ok: true, data: expenseTx },
  };
}

export function applyToggleBillActive(
  state: LedgerState,
  billId: string,
): { nextState: LedgerState; result: ActionResult } {
  const exists = state.bills.some((b) => b.id === billId);
  if (!exists) {
    return {
      nextState: state,
      result: { ok: false, error: 'Recurring bill not found.' },
    };
  }
  return {
    nextState: {
      ...state,
      bills: state.bills.map((b) =>
        b.id === billId ? { ...b, active: !b.active } : b,
      ),
    },
    result: { ok: true },
  };
}

export function applyDeleteBill(
  state: LedgerState,
  billId: string,
): { nextState: LedgerState; result: ActionResult } {
  const exists = state.bills.some((b) => b.id === billId);
  if (!exists) {
    return {
      nextState: state,
      result: { ok: false, error: 'Recurring bill not found.' },
    };
  }
  return {
    nextState: {
      ...state,
      bills: state.bills.filter((b) => b.id !== billId),
    },
    result: { ok: true },
  };
}

export function useLedgerStore(): LedgerStoreValue {
  const [state, setState] = useState<LedgerState>(() => loadInitialState());
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const stateRef = useRef<LedgerState>(state);
  stateRef.current = state;

  useEffect(() => {
    persistLedgerState(state);
  }, [state]);

  const commit = useCallback((nextState: LedgerState, undoMessage?: string) => {
    const previousState = stateRef.current;
    if (undoMessage) {
      setUndoSnapshot({
        id: createId('undo'),
        message: undoMessage,
        previousState,
        createdAt: Date.now(),
      });
    }
    stateRef.current = nextState;
    setState(nextState);
    persistLedgerState(nextState);
  }, []);

  const addFromParsed = useCallback(
    (entry: ParsedEntry): ActionResult<Transaction | UtangRecord> => {
      const { nextState, result } = applyAddFromParsed(stateRef.current, entry);
      if (result.ok) {
        commit(nextState);
      }
      return result;
    },
    [commit],
  );

  const addTransaction = useCallback(
    (input: NewTransactionInput): ActionResult<Transaction> => {
      const { nextState, result } = applyAddTransaction(stateRef.current, input);
      if (result.ok) {
        commit(nextState);
      }
      return result;
    },
    [commit],
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<NewTransactionInput>): ActionResult<Transaction> => {
      const { nextState, result } = applyUpdateTransaction(stateRef.current, id, patch);
      if (result.ok) {
        commit(nextState);
      }
      return result;
    },
    [commit],
  );

  const deleteTransaction = useCallback(
    (id: string): ActionResult => {
      const target = stateRef.current.transactions.find((tx) => tx.id === id);
      const { nextState, result } = applyDeleteTransaction(stateRef.current, id);
      if (result.ok) {
        commit(
          nextState,
          target ? `Deleted ${target.description}.` : 'Deleted transaction.',
        );
      }
      return result;
    },
    [commit],
  );

  const addWallet = useCallback(
    (input: NewWalletInput): ActionResult<Wallet> => {
      const { nextState, result } = applyAddWallet(stateRef.current, input);
      if (result.ok) {
        commit(nextState);
      }
      return result;
    },
    [commit],
  );

  const archiveWallet = useCallback(
    (id: string): ActionResult => {
      const target = stateRef.current.wallets.find((w) => w.id === id);
      const { nextState, result } = applyArchiveWallet(stateRef.current, id);
      if (result.ok) {
        commit(nextState, target ? `Archived wallet ${target.name}.` : 'Archived wallet.');
      }
      return result;
    },
    [commit],
  );

  const transferBetweenWallets = useCallback(
    (
      fromWalletId: string,
      toWalletId: string,
      amount: number,
      note?: string,
      date?: string,
    ): ActionResult<Transaction> => {
      const { nextState, result } = applyTransferBetweenWallets(
        stateRef.current,
        fromWalletId,
        toWalletId,
        amount,
        note,
        date,
      );
      if (result.ok) {
        commit(nextState);
      }
      return result;
    },
    [commit],
  );

  const addUtang = useCallback(
    (input: NewUtangInput): ActionResult<UtangRecord> => {
      const { nextState, result } = applyAddUtang(stateRef.current, input);
      if (result.ok) {
        commit(nextState);
      }
      return result;
    },
    [commit],
  );

  const settleUtang = useCallback(
    (utangId: string, walletId: string, date?: string): ActionResult<Transaction> => {
      const target = stateRef.current.utangs.find((u) => u.id === utangId);
      const { nextState, result } = applySettleUtang(
        stateRef.current,
        utangId,
        walletId,
        date,
      );
      if (result.ok) {
        commit(
          nextState,
          target ? `Settled utang with ${target.person}.` : 'Settled utang record.',
        );
      }
      return result;
    },
    [commit],
  );

  const deleteUtang = useCallback(
    (utangId: string): ActionResult => {
      const target = stateRef.current.utangs.find((u) => u.id === utangId);
      const { nextState, result } = applyDeleteUtang(stateRef.current, utangId);
      if (result.ok) {
        commit(
          nextState,
          target ? `Removed utang with ${target.person}.` : 'Removed utang record.',
        );
      }
      return result;
    },
    [commit],
  );

  const addBill = useCallback(
    (input: NewBillInput): ActionResult<RecurringBill> => {
      const { nextState, result } = applyAddBill(stateRef.current, input);
      if (result.ok) {
        commit(nextState);
      }
      return result;
    },
    [commit],
  );

  const markBillPaid = useCallback(
    (billId: string, walletId?: string, date?: string): ActionResult<Transaction> => {
      const target = stateRef.current.bills.find((b) => b.id === billId);
      const { nextState, result } = applyMarkBillPaid(
        stateRef.current,
        billId,
        walletId,
        date,
      );
      if (result.ok) {
        commit(
          nextState,
          target ? `Marked ${target.name} paid.` : 'Marked recurring bill paid.',
        );
      }
      return result;
    },
    [commit],
  );

  const toggleBillActive = useCallback(
    (billId: string): ActionResult => {
      const { nextState, result } = applyToggleBillActive(stateRef.current, billId);
      if (result.ok) {
        commit(nextState);
      }
      return result;
    },
    [commit],
  );

  const deleteBill = useCallback(
    (billId: string): ActionResult => {
      const target = stateRef.current.bills.find((b) => b.id === billId);
      const { nextState, result } = applyDeleteBill(stateRef.current, billId);
      if (result.ok) {
        commit(
          nextState,
          target ? `Removed recurring bill ${target.name}.` : 'Removed recurring bill.',
        );
      }
      return result;
    },
    [commit],
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const current = stateRef.current;
      const nextSettings: AppSettings = {
        ...current.settings,
        ...patch,
      };
      if (patch.monthlyBudget !== undefined) {
        nextSettings.monthlyBudget = Number.isFinite(patch.monthlyBudget)
          ? roundMoney(Math.min(MAX_MONEY_AMOUNT, Math.max(0, patch.monthlyBudget)))
          : current.settings.monthlyBudget;
      }
      if (patch.expectedPaydayIncome !== undefined) {
        nextSettings.expectedPaydayIncome = Number.isFinite(patch.expectedPaydayIncome)
          ? roundMoney(Math.min(MAX_MONEY_AMOUNT, Math.max(0, patch.expectedPaydayIncome)))
          : current.settings.expectedPaydayIncome;
      }
      if (patch.paydayDays !== undefined) {
        nextSettings.paydayDays = Array.from(
          new Set(
            patch.paydayDays
              .map((d) => Math.round(d))
              .filter((d) => Number.isFinite(d) && d >= 1 && d <= 31),
          ),
        ).sort((a, b) => a - b);
      }
      if (patch.userName !== undefined) {
        nextSettings.userName =
          sanitizeBoundedText(patch.userName, 60) || undefined;
      }
      commit({
        ...current,
        settings: nextSettings,
      });
    },
    [commit],
  );

  const setProUnlocked = useCallback(
    (unlocked: boolean) => {
      const current = stateRef.current;
      commit({
        ...current,
        settings: {
          ...current.settings,
          isPro: unlocked,
          proUnlockedAt: unlocked ? new Date().toISOString() : undefined,
        },
      });
    },
    [commit],
  );

  const setProLicenseKey = useCallback(
    (licenseKey: string | undefined) => {
      const current = stateRef.current;
      const clean = licenseKey ? sanitizeBoundedText(licenseKey, 1024) || undefined : undefined;
      commit({
        ...current,
        settings: {
          ...current.settings,
          proLicenseKey: clean,
          isPro: Boolean(clean),
          proUnlockedAt: clean ? new Date().toISOString() : undefined,
        },
      });
    },
    [commit],
  );

  const loadSampleMonth = useCallback(() => {
    const current = stateRef.current;
    const sample = createSampleLedger(new Date());
    commit(
      {
        ...sample,
        settings: {
          ...sample.settings,
          currency: current.settings.currency,
          theme: current.settings.theme,
          isPro: current.settings.isPro,
          proUnlockedAt: current.settings.proUnlockedAt,
          proLicenseKey: current.settings.proLicenseKey,
          privacyShieldDefault: current.settings.privacyShieldDefault,
          userName: current.settings.userName,
        },
      },
      'Loaded sample month data.',
    );
  }, [commit]);

  const startFresh = useCallback(() => {
    const current = stateRef.current;
    const fresh = createFreshLedger(new Date(), current.settings.currency);
    commit(
      {
        ...fresh,
        settings: {
          ...fresh.settings,
          theme: current.settings.theme,
          isPro: current.settings.isPro,
          proUnlockedAt: current.settings.proUnlockedAt,
          proLicenseKey: current.settings.proLicenseKey,
          privacyShieldDefault: current.settings.privacyShieldDefault,
          userName: current.settings.userName,
        },
      },
      'Started a fresh empty ledger.',
    );
  }, [commit]);

  const importLedger = useCallback(
    (imported: LedgerState): ActionResult => {
      const validated = parseImportedLedgerJson(JSON.stringify(imported));
      if (!validated.ok) {
        return { ok: false, error: validated.error };
      }
      commit(validated.state, 'Restored ledger backup.');
      return { ok: true };
    },
    [commit],
  );

  const undoLastAction = useCallback(() => {
    if (!undoSnapshot) {
      return;
    }
    const restored = undoSnapshot.previousState;
    stateRef.current = restored;
    setState(restored);
    persistLedgerState(restored);
    setUndoSnapshot(null);
  }, [undoSnapshot]);

  const dismissUndo = useCallback(() => {
    setUndoSnapshot(null);
  }, []);

  return {
    state,
    undoSnapshot,
    addFromParsed,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addWallet,
    archiveWallet,
    transferBetweenWallets,
    addUtang,
    settleUtang,
    deleteUtang,
    addBill,
    markBillPaid,
    toggleBillActive,
    deleteBill,
    updateSettings,
    setProUnlocked,
    setProLicenseKey,
    loadSampleMonth,
    startFresh,
    importLedger,
    undoLastAction,
    dismissUndo,
  };
}
