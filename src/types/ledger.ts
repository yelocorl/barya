import type { ReactNode } from 'react';

export const LEDGER_SCHEMA_VERSION = 1 as const;
export const FREE_WALLET_LIMIT = 3 as const;
export const FREE_RUNWAY_DAYS = 30 as const;
export const PRO_RUNWAY_DAYS = 90 as const;
export const PRO_PRICE_PHP = 199 as const;
export const PRO_PRICE_USD = 3.99 as const;

export type CurrencyCode = 'PHP' | 'USD';
export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export type WalletKind = 'cash' | 'ewallet' | 'bank' | 'credit';

export type TransactionKind =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'utang_lent'
  | 'utang_borrowed'
  | 'utang_settlement';

export type CategoryId =
  | 'food'
  | 'coffee'
  | 'groceries'
  | 'transport'
  | 'bills'
  | 'shopping'
  | 'health'
  | 'leisure'
  | 'salary'
  | 'freelance'
  | 'utang'
  | 'transfer'
  | 'other';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  kindHint: 'expense' | 'income' | 'both';
}

export const CATEGORY_META: Record<CategoryId, CategoryMeta> = {
  food: { id: 'food', label: 'Food & Dining', shortLabel: 'Food', kindHint: 'expense' },
  coffee: { id: 'coffee', label: 'Coffee & Drinks', shortLabel: 'Coffee', kindHint: 'expense' },
  groceries: { id: 'groceries', label: 'Groceries & Market', shortLabel: 'Groceries', kindHint: 'expense' },
  transport: { id: 'transport', label: 'Transport & Commute', shortLabel: 'Transport', kindHint: 'expense' },
  bills: { id: 'bills', label: 'Bills & Utilities', shortLabel: 'Bills', kindHint: 'expense' },
  shopping: { id: 'shopping', label: 'Shopping & Supplies', shortLabel: 'Shopping', kindHint: 'expense' },
  health: { id: 'health', label: 'Health & Pharmacy', shortLabel: 'Health', kindHint: 'expense' },
  leisure: { id: 'leisure', label: 'Leisure & Hangouts', shortLabel: 'Leisure', kindHint: 'expense' },
  salary: { id: 'salary', label: 'Salary & Payday', shortLabel: 'Salary', kindHint: 'income' },
  freelance: { id: 'freelance', label: 'Freelance & Side Income', shortLabel: 'Freelance', kindHint: 'income' },
  utang: { id: 'utang', label: 'Utang & Splits', shortLabel: 'Utang', kindHint: 'both' },
  transfer: { id: 'transfer', label: 'Wallet Transfer', shortLabel: 'Transfer', kindHint: 'both' },
  other: { id: 'other', label: 'Other', shortLabel: 'Other', kindHint: 'both' },
};

export type UtangDirection = 'owed_to_me' | 'i_owe';
export type UtangStatus = 'open' | 'settled';
export type BillFrequency = 'monthly' | 'biweekly' | 'weekly';
export type ReminderLanguage = 'taglish' | 'english';

export type PipitMood = 'calm' | 'celebrating' | 'cautious' | 'cheering' | 'cozy';

export type ShareCardTheme =
  | 'terracotta_paper'
  | 'warm_ink'
  | 'bamboo_jade'
  | 'brass_ledger';

export const PRO_SHARE_CARD_THEMES: readonly ShareCardTheme[] = [
  'bamboo_jade',
  'brass_ledger',
] as const;

export type AppTab = 'today' | 'wallets' | 'utang' | 'bills' | 'settings';

export type AppRoute =
  | { view: 'landing' }
  | { view: 'app'; tab: AppTab };

export interface Wallet {
  id: string;
  name: string;
  kind: WalletKind;
  openingBalance: number;
  aliases: string[];
  archived?: boolean;
  createdAt: string;
}

export interface Transaction {
  id: string;
  kind: TransactionKind;
  amount: number;
  description: string;
  category: CategoryId;
  walletId: string;
  toWalletId?: string;
  counterparty?: string;
  utangId?: string;
  settlementDirection?: UtangDirection;
  billId?: string;
  date: string; // Local calendar date YYYY-MM-DD
  createdAt: string; // ISO timestamp
  rawInput?: string;
}

export interface UtangRecord {
  id: string;
  person: string;
  direction: UtangDirection;
  amount: number;
  reason: string;
  date: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  status: UtangStatus;
  originWalletId?: string;
  settledAt?: string;
  settledWalletId?: string;
  settlementTransactionId?: string;
  createdAt: string;
}

export interface RecurringBill {
  id: string;
  name: string;
  amount: number;
  category: CategoryId;
  walletId: string;
  dueDay: number; // 1..31
  frequency: BillFrequency;
  lastPaidMonth?: string; // YYYY-MM
  lastPaidDate?: string; // YYYY-MM-DD
  active: boolean;
}

export interface VerifiedProLicense {
  lid: string;
  tier: 'pro';
  provider: 'paymongo' | 'stripe' | 'lemonsqueezy' | 'gumroad' | 'manual';
  orderId: string;
  amountMinor: number;
  currency: CurrencyCode;
  emailHash?: string;
  iat: string;
}

export interface AppSettings {
  currency: CurrencyCode;
  monthlyBudget: number;
  paydayDays: number[]; // e.g. [15, 30]
  expectedPaydayIncome: number;
  theme: ThemeMode;
  isPro: boolean;
  proUnlockedAt?: string;
  proLicenseKey?: string;
  privacyShieldDefault: boolean;
  userName?: string;
}

export interface LedgerState {
  version: number;
  wallets: Wallet[];
  transactions: Transaction[];
  utangs: UtangRecord[];
  bills: RecurringBill[];
  settings: AppSettings;
  dataMode: 'sample' | 'fresh';
}

export type ParseConfidence = 'high' | 'medium' | 'low';

export interface ParsedEntry {
  rawInput: string;
  kind: TransactionKind;
  amount: number | null;
  description: string;
  category: CategoryId;
  walletId: string;
  toWalletId?: string;
  counterparty?: string;
  utangDirection?: UtangDirection;
  date: string; // YYYY-MM-DD
  confidence: ParseConfidence;
  warnings: string[];
  matchedWalletByDefault: boolean;
}

export interface WalletBalanceSummary {
  wallet: Wallet;
  balance: number;
  monthlyInflow: number;
  monthlyOutflow: number;
  transactionCount: number;
}

export interface MathStep {
  label: string;
  value: number;
  operator?: '+' | '-' | '/' | '=';
  unit?: 'currency' | 'days';
}

export interface SafeToSpendBreakdown {
  monthlyBudget: number;
  spentThisMonth: number;
  unpaidBillsRemaining: number;
  remainingBudget: number;
  daysLeftInMonth: number;
  dailyAllowanceToday: number;
  safeToSpendToday: number;
  spentToday: number;
  remainingToday: number;
  budgetUtilizationPct: number;
  status: 'healthy' | 'cautious' | 'over';
  mathSteps: MathStep[];
}

export interface RunwayEvent {
  id: string;
  date: string; // YYYY-MM-DD
  label: string;
  kind: 'payday' | 'bill' | 'utang_due';
  delta: number;
  projectedBalance: number;
  isProHorizon: boolean;
}

export interface CashflowRunway {
  startingLiquidBalance: number;
  horizonDays: number;
  lowestProjectedBalance: number;
  lowestBalanceDate: string;
  endingBalance: number;
  events: RunwayEvent[];
}

export interface HabitChip {
  id: string;
  label: string;
  prefillText: string;
  category: CategoryId;
  walletId: string;
  amount: number;
  frequency: number;
}

export type BudgetHealthGrade = 'A+' | 'A' | 'B+' | 'B' | 'C' | 'Reset';

export interface VibeSummary {
  streakDays: number;
  healthGrade: BudgetHealthGrade;
  spendingPersonality: string;
  topCategory: CategoryId | null;
  topCategorySharePct: number;
  monthlySpent: number;
  safeToSpendToday: number;
  totalTransactionsThisMonth: number;
  settledUtangCount: number;
  mood: PipitMood;
  moodCaption: string;
}

export type QaIntent =
  | 'spend_category'
  | 'affordability'
  | 'utang_summary'
  | 'week_comparison'
  | 'wallet_balances'
  | 'top_expenses'
  | 'safe_today'
  | 'fallback';

export interface QaCitation {
  id: string;
  date: string;
  label: string;
  amount: number;
  meta: string;
}

export interface QaAnswer {
  question: string;
  intent: QaIntent;
  headline: string;
  detail: string;
  metricLabel?: string;
  metricValue?: string;
  citations: QaCitation[];
  suggestedFollowUps: string[];
}

export interface UndoSnapshot {
  id: string;
  message: string;
  previousState: LedgerState;
  createdAt: number;
}

export type ImportResult =
  | { ok: true; state: LedgerState }
  | { ok: false; error: string };

export interface NewWalletInput {
  name: string;
  kind: WalletKind;
  openingBalance: number;
  aliases?: string[];
}

export interface NewTransactionInput {
  kind: TransactionKind;
  amount: number;
  description: string;
  category: CategoryId;
  walletId: string;
  toWalletId?: string;
  counterparty?: string;
  date: string;
  rawInput?: string;
}

export interface NewUtangInput {
  person: string;
  direction: UtangDirection;
  amount: number;
  reason: string;
  date: string;
  dueDate?: string;
  originWalletId?: string;
  recordWalletMovement?: boolean;
}

export interface NewBillInput {
  name: string;
  amount: number;
  category: CategoryId;
  walletId: string;
  dueDay: number;
  frequency: BillFrequency;
}

export interface ActionResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
  requiresPro?: boolean;
}

export interface LedgerStoreValue {
  state: LedgerState;
  undoSnapshot: UndoSnapshot | null;
  addFromParsed: (entry: ParsedEntry) => ActionResult<Transaction | UtangRecord>;
  addTransaction: (input: NewTransactionInput) => ActionResult<Transaction>;
  updateTransaction: (id: string, patch: Partial<NewTransactionInput>) => ActionResult<Transaction>;
  deleteTransaction: (id: string) => ActionResult;
  addWallet: (input: NewWalletInput) => ActionResult<Wallet>;
  archiveWallet: (id: string) => ActionResult;
  transferBetweenWallets: (
    fromWalletId: string,
    toWalletId: string,
    amount: number,
    note?: string,
    date?: string,
  ) => ActionResult<Transaction>;
  addUtang: (input: NewUtangInput) => ActionResult<UtangRecord>;
  settleUtang: (utangId: string, walletId: string, date?: string) => ActionResult<Transaction>;
  deleteUtang: (utangId: string) => ActionResult;
  addBill: (input: NewBillInput) => ActionResult<RecurringBill>;
  markBillPaid: (billId: string, walletId?: string, date?: string) => ActionResult<Transaction>;
  toggleBillActive: (billId: string) => ActionResult;
  deleteBill: (billId: string) => ActionResult;
  updateSettings: (patch: Partial<AppSettings>) => void;
  setProUnlocked: (unlocked: boolean) => void;
  setProLicenseKey: (licenseKey: string | undefined) => void;
  loadSampleMonth: () => void;
  startFresh: () => void;
  importLedger: (imported: LedgerState) => ActionResult;
  undoLastAction: () => void;
  dismissUndo: () => void;
}

// Shared UI Component Props (cross-module contracts)

export interface PipitMascotProps {
  mood: PipitMood;
  size?: 'sm' | 'md' | 'lg';
  caption?: string;
  showCoin?: boolean;
  className?: string;
}

export interface ShareCardModalProps {
  open: boolean;
  onClose: () => void;
  summary: VibeSummary;
  currency: CurrencyCode;
  isPro: boolean;
  privacyShieldDefault: boolean;
  userName?: string;
  onRequestUpgrade: (reason?: string) => void;
}

export interface ProUpgradeModalProps {
  open: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  isPro: boolean;
  onToggleProPreview: (next: boolean) => void;
  allowLocalProPreview?: boolean;
  checkoutUrl?: string;
  triggerReason?: string;
  proLicenseKey?: string;
  licenseEnforcementActive?: boolean;
  verifiedLicense?: VerifiedProLicense | null;
  onActivateLicenseKey?: (rawKey: string) => Promise<{ ok: boolean; error?: string }>;
  onRemoveLicenseKey?: () => void;
  playBillingMode?: boolean;
  playLocalizedPrice?: string;
  onPurchaseWithPlay?: () => Promise<{ ok: boolean; cancelled?: boolean; error?: string }>;
  onRestorePlayPurchase?: () => Promise<{ ok: boolean; error?: string }>;
}

export interface LandingPageProps {
  onOpenApp: (initialTab?: AppTab) => void;
  onCommitHeroEntry: (entry: ParsedEntry) => void;
  currency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  theme: ResolvedTheme;
  onToggleTheme: () => void;
  isPro: boolean;
  onToggleProPreview: (next: boolean) => void;
  allowLocalProPreview?: boolean;
  checkoutUrl?: string;
  sampleWallets: Wallet[];
  parseEntry: (input: string) => ParsedEntry;
}

export interface AppShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onGoLanding: () => void;
  theme: ResolvedTheme;
  onToggleTheme: () => void;
  currency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  isPro: boolean;
  onOpenUpgrade: (reason?: string) => void;
  onOpenShareCard: () => void;
  openUtangCount: number;
  unpaidBillsCount: number;
  children: ReactNode;
}
