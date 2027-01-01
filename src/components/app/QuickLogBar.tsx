import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Mic, MicOff, X } from 'lucide-react';
import {
  CATEGORY_META,
  type CategoryId,
  type CurrencyCode,
  type HabitChip,
  type ParsedEntry,
  type TransactionKind,
  type Wallet,
} from '@/types/ledger';
import { parseNaturalInput } from '@/engine/nlpParser';
import { formatMoney } from '@/engine/money';

export interface QuickLogBarProps {
  wallets: Wallet[];
  currency: CurrencyCode;
  habitChips: HabitChip[];
  onCommit: (entry: ParsedEntry) => { ok: boolean; error?: string };
  initialText?: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const EDITABLE_KINDS: readonly { value: TransactionKind; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'utang_lent', label: 'Utang lent (owed to me)' },
  { value: 'utang_borrowed', label: 'Utang borrowed (I owe)' },
];

const CATEGORY_OPTIONS = Object.values(CATEGORY_META);

const STARTER_EXAMPLES: readonly { id: string; label: string; text: string }[] = [
  { id: 'ex-lunch', label: 'Jollibee lunch 245 gcash', text: 'Jollibee lunch 245 gcash' },
  { id: 'ex-coffee', label: 'Iced coffee 145 cash', text: 'Iced coffee 145 cash' },
  { id: 'ex-sweldo', label: 'Sweldo 28k bpi', text: 'sweldo 28k bpi' },
];

function getKindBadgeLabel(kind: TransactionKind): string {
  switch (kind) {
    case 'income':
      return 'Income';
    case 'transfer':
      return 'Transfer';
    case 'utang_lent':
      return 'Utang lent';
    case 'utang_borrowed':
      return 'Utang borrowed';
    case 'utang_settlement':
      return 'Utang settlement';
    default:
      return 'Expense';
  }
}

export function QuickLogBar({
  wallets,
  currency,
  habitChips,
  onCommit,
  initialText = '',
}: QuickLogBarProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const activeWallets = useMemo(
    () => wallets.filter((w) => !w.archived),
    [wallets],
  );

  const [rawInput, setRawInput] = useState(initialText);
  const [overrides, setOverrides] = useState<Partial<ParsedEntry>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);

  const speechSupported = useMemo(() => getSpeechRecognitionCtor() !== null, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore teardown errors from browser speech engine
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const trimmed = rawInput.trim();

  const parsedBase = useMemo(() => {
    if (!trimmed) {
      return null;
    }
    return parseNaturalInput(trimmed, activeWallets);
  }, [trimmed, activeWallets]);

  const draft: ParsedEntry | null = useMemo(() => {
    if (!parsedBase) {
      return null;
    }
    const merged: ParsedEntry = {
      ...parsedBase,
      ...overrides,
    };

    if (merged.kind === 'utang_lent') {
      merged.utangDirection = 'owed_to_me';
    } else if (merged.kind === 'utang_borrowed') {
      merged.utangDirection = 'i_owe';
    } else {
      merged.utangDirection = undefined;
    }

    if (merged.kind === 'transfer' && !merged.toWalletId) {
      const fallbackDest = activeWallets.find((w) => w.id !== merged.walletId);
      if (fallbackDest) {
        merged.toWalletId = fallbackDest.id;
      }
    }

    return merged;
  }, [parsedBase, overrides, activeWallets]);

  function handleInputChange(nextValue: string) {
    setRawInput(nextValue);
    setOverrides({});
    setSubmitError(null);
    if (statusMessage) {
      setStatusMessage(null);
    }
  }

  function handlePickChip(text: string) {
    setRawInput(text);
    setOverrides({});
    setSubmitError(null);
    setStatusMessage(null);
    inputRef.current?.focus();
  }

  function handleClear() {
    setRawInput('');
    setOverrides({});
    setSubmitError(null);
    inputRef.current?.focus();
  }

  function handleToggleVoice() {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSubmitError('Voice input is unavailable in this browser. Type your entry directly instead.');
      return;
    }

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop error if already inactive
      }
      setIsListening(false);
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = 'en-PH';
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i];
          if (item && item[0]?.transcript) {
            parts.push(item[0].transcript);
          }
        }
        const transcript = parts.join(' ').trim();
        if (transcript) {
          setRawInput(transcript);
          setOverrides({});
          setSubmitError(null);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setSubmitError('Microphone permission was blocked. Allow microphone access or type your entry.');
        } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
          setSubmitError('Voice dictation could not finish. Type your entry or try speaking again.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setSubmitError(null);
      setStatusMessage('Listening for your entry...');
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setSubmitError('Voice dictation could not start in this browser. Type your entry instead.');
    }
  }

  function validateDraft(entry: ParsedEntry): string | null {
    if (entry.amount === null || !Number.isFinite(entry.amount) || entry.amount <= 0) {
      return 'Enter an amount greater than 0 before saving.';
    }
    if (!entry.walletId) {
      return 'Choose a wallet for this entry.';
    }
    if (entry.kind === 'transfer') {
      if (!entry.toWalletId) {
        return 'Choose a destination wallet for this transfer.';
      }
      if (entry.toWalletId === entry.walletId) {
        return 'Choose two different wallets for a transfer.';
      }
    }
    if (
      (entry.kind === 'utang_lent' || entry.kind === 'utang_borrowed') &&
      !entry.counterparty?.trim()
    ) {
      return 'Add the person name for this utang record.';
    }
    return null;
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) {
      return;
    }

    const validationError = validateDraft(draft);
    if (validationError) {
      setSubmitError(validationError);
      return;
    }

    const result = onCommit(draft);
    if (!result.ok) {
      setSubmitError(result.error ?? 'Could not save this entry. Check the details and try again.');
      return;
    }

    setRawInput('');
    setOverrides({});
    setSubmitError(null);
    setStatusMessage(
      `Saved ${draft.description || getKindBadgeLabel(draft.kind)} (${formatMoney(draft.amount ?? 0, currency)}).`,
    );
    inputRef.current?.focus();
  }

  const isUtang = draft?.kind === 'utang_lent' || draft?.kind === 'utang_borrowed';
  const isTransfer = draft?.kind === 'transfer';

  const canSave = draft !== null && validateDraft(draft) === null;

  return (
    <section aria-label="Quick log entry" className="barya-card p-3 md:p-5">
      <form onSubmit={handleSubmit} className="space-y-2 md:space-y-3">
        <div>
          <label
            htmlFor={inputId}
            className="mb-1 block text-xs font-medium text-[var(--text-secondary)] md:mb-1.5 md:text-sm md:text-[var(--text-primary)]"
          >
            Log an expense, income, transfer, or utang
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                maxLength={300}
                value={rawInput}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder="Try: Jollibee lunch 245 gcash or sweldo 28k bpi"
                autoComplete="off"
                className="min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 pr-11 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              {rawInput && (
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Clear quick log input"
                  className="absolute right-0.5 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {speechSupported ? (
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  aria-pressed={isListening}
                  aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
                  className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border px-3.5 text-sm font-medium transition-colors ${
                    isListening
                      ? 'border-[var(--accent-clay)] bg-[var(--accent-clay-soft)] text-[var(--accent-clay-text)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <Mic className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span className="sm:sr-only lg:not-sr-only">
                    {isListening ? 'Stop' : 'Speak'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Voice input unavailable in this browser"
                  aria-label="Voice input unavailable in this browser"
                  className="inline-flex min-h-11 min-w-11 cursor-not-allowed items-center justify-center rounded-[var(--radius-md)] border border-[var(--btn-disabled-border)] bg-[var(--btn-disabled-bg)] px-3 text-[var(--btn-disabled-text)]"
                >
                  <MicOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}

              <button
                type="submit"
                disabled={!canSave}
                className="barya-btn-primary inline-flex flex-1 items-center justify-center gap-2 px-4 text-sm sm:flex-none"
              >
                <Check className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Save entry</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live status region */}
        {(statusMessage || isListening) && !submitError && (
          <p role="status" aria-live="polite" className="text-sm text-[var(--accent-jade-text)]">
            {isListening ? 'Listening now. Speak a line like Jollibee lunch 245 gcash.' : statusMessage}
          </p>
        )}

        {/* Inline Human-in-the-Loop Editable Preview Pill */}
        {draft && (
          <div className="rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-3.5 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-clay-text)]">
                  {getKindBadgeLabel(draft.kind)}
                </span>
                <span className="font-money text-base font-semibold text-[var(--text-primary)]">
                  {draft.amount !== null ? formatMoney(draft.amount, currency) : 'Amount needed'}
                </span>
                {draft.matchedWalletByDefault && activeWallets.length > 0 && (
                  <span className="text-xs text-[var(--text-muted)]">
                    Default wallet selected
                  </span>
                )}
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                Review or adjust before saving
              </span>
            </div>

            {draft.warnings.length > 0 && (
              <div
                role="status"
                className="mb-3 rounded-[var(--radius-sm)] bg-[var(--accent-brass-soft)] px-3 py-2 text-sm text-[var(--accent-brass-text)]"
              >
                {draft.warnings.join(' ')}
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="mb-3 rounded-[var(--radius-sm)] bg-[var(--accent-danger-soft)] px-3 py-2 text-sm text-[var(--accent-danger-text)]"
              >
                {submitError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor={`${inputId}-kind`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Type
                </label>
                <select
                  id={`${inputId}-kind`}
                  value={draft.kind}
                  onChange={(e) => {
                    const nextKind = e.target.value as TransactionKind;
                    setOverrides((prev) => ({
                      ...prev,
                      kind: nextKind,
                      category:
                        nextKind === 'transfer'
                          ? 'transfer'
                          : nextKind === 'utang_lent' || nextKind === 'utang_borrowed'
                            ? 'utang'
                            : prev.category,
                    }));
                    setSubmitError(null);
                  }}
                  className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                >
                  {EDITABLE_KINDS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`${inputId}-amount`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Amount
                </label>
                <input
                  id={`${inputId}-amount`}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  value={draft.amount ?? ''}
                  onChange={(e) => {
                    const parsedNum = Number.parseFloat(e.target.value);
                    setOverrides((prev) => ({
                      ...prev,
                      amount: Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : null,
                    }));
                    setSubmitError(null);
                  }}
                  placeholder="0.00"
                  className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor={`${inputId}-wallet`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {isTransfer ? 'From wallet' : 'Wallet'}
                </label>
                <select
                  id={`${inputId}-wallet`}
                  value={draft.walletId}
                  onChange={(e) => {
                    setOverrides((prev) => ({
                      ...prev,
                      walletId: e.target.value,
                      matchedWalletByDefault: false,
                    }));
                    setSubmitError(null);
                  }}
                  className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                >
                  {activeWallets.map((wallet) => (
                    <option key={wallet.id} value={wallet.id}>
                      {wallet.name}
                    </option>
                  ))}
                </select>
              </div>

              {isTransfer ? (
                <div>
                  <label
                    htmlFor={`${inputId}-to-wallet`}
                    className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    To wallet
                  </label>
                  <select
                    id={`${inputId}-to-wallet`}
                    value={draft.toWalletId ?? ''}
                    onChange={(e) => {
                      setOverrides((prev) => ({
                        ...prev,
                        toWalletId: e.target.value,
                      }));
                      setSubmitError(null);
                    }}
                    className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                  >
                    {activeWallets.map((wallet) => (
                      <option key={wallet.id} value={wallet.id}>
                        {wallet.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : isUtang ? (
                <div>
                  <label
                    htmlFor={`${inputId}-person`}
                    className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Person
                  </label>
                  <input
                    id={`${inputId}-person`}
                    type="text"
                    value={draft.counterparty ?? ''}
                    onChange={(e) => {
                      setOverrides((prev) => ({
                        ...prev,
                        counterparty: e.target.value,
                      }));
                      setSubmitError(null);
                    }}
                    placeholder="Name"
                    className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                  />
                </div>
              ) : (
                <div>
                  <label
                    htmlFor={`${inputId}-category`}
                    className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Category
                  </label>
                  <select
                    id={`${inputId}-category`}
                    value={draft.category}
                    onChange={(e) => {
                      setOverrides((prev) => ({
                        ...prev,
                        category: e.target.value as CategoryId,
                      }));
                    }}
                    className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="sm:col-span-2 lg:col-span-3">
                <label
                  htmlFor={`${inputId}-desc`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Note or description
                </label>
                <input
                  id={`${inputId}-desc`}
                  type="text"
                  value={draft.description}
                  onChange={(e) => {
                    setOverrides((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }));
                  }}
                  placeholder="Short note"
                  className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor={`${inputId}-date`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Date
                </label>
                <input
                  id={`${inputId}-date`}
                  type="date"
                  value={draft.date}
                  onChange={(e) => {
                    setOverrides((prev) => ({
                      ...prev,
                      date: e.target.value,
                    }));
                  }}
                  className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)]"
                />
              </div>
            </div>
          </div>
        )}

        {/* Standalone error when voice failed with empty input */}
        {!draft && submitError && (
          <p role="alert" className="text-sm text-[var(--accent-danger-text)]">
            {submitError}
          </p>
        )}

        {/* Learned 1-Tap Habit Chips or Starter Examples */}
        <div className="barya-scroll-strip flex flex-nowrap items-center gap-2 overflow-x-auto py-0.5 md:flex-wrap md:overflow-visible">
          <span className="shrink-0 whitespace-nowrap text-xs font-medium text-[var(--text-muted)]">
            {habitChips.length > 0 ? 'Quick habits:' : 'Try an example:'}
          </span>
          {habitChips.length > 0
            ? habitChips.slice(0, 5).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => handlePickChip(chip.prefillText)}
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                >
                  <span>{chip.label}</span>
                  <span className="font-money text-xs text-[var(--text-secondary)]">
                    {formatMoney(chip.amount, currency)}
                  </span>
                </button>
              ))
            : STARTER_EXAMPLES.map((example) => (
                <button
                  key={example.id}
                  type="button"
                  onClick={() => handlePickChip(example.text)}
                  className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                >
                  {example.label}
                </button>
              ))}
        </div>
      </form>
    </section>
  );
}
